"""Free native PG17 + GnuPG backup preparation. No database writes or restore commands.
Default --check does not connect. --execute prompts locally; never pass a password argument.
"""
import argparse, datetime, getpass, hashlib, json, os, pathlib, re, shutil, subprocess, sys, tempfile, uuid

SOURCE_HOST = 'aws-0-ap-northeast-2.pooler.supabase.com'
SOURCE_USER = 'postgres.zbdnvdjleipnrprpwqyd'

def prerequisites():
    result = {}
    for tool in ('pg_dump', 'pg_dumpall', 'pg_restore', 'psql', 'gpg'):
        path = shutil.which(tool)
        if not path:
            result[tool] = 'MISSING'
            continue
        proc = subprocess.run([path, '--version'], capture_output=True, text=True)
        version = proc.stdout.splitlines()[0] if proc.returncode == 0 else 'ERROR'
        if tool != 'gpg' and not re.search(r'\b17\.', version):
            version = 'REQUIRES_POSTGRESQL_17'
        result[tool] = version
    return result

def private_directory(value, windows_acl_confirmed=False):
    directory = pathlib.Path(value).expanduser().resolve()
    if any((parent / '.git').exists() for parent in (directory, *directory.parents)):
        raise ValueError('BACKUP_DIRECTORY_MUST_BE_OUTSIDE_GIT')
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    if os.name == 'nt':
        if not windows_acl_confirmed:
            raise ValueError('VERIFY_PRIVATE_WINDOWS_DIRECTORY_ACL_FIRST')
    elif directory.stat().st_mode & 0o077:
        raise ValueError('BACKUP_DIRECTORY_MUST_BE_OWNER_ONLY')
    return directory

def export_commands():
    # Full archive, not just public schema: Auth/data/ACL/FK need preservation too.
    return [('roles.sql.gpg', ['pg_dumpall', '--roles-only', '--no-role-passwords']),
            ('database.dump.gpg', ['pg_dump', '--format=custom', '--compress=3', '--lock-wait-timeout=5s'])]

def encrypt_export(command, destination, recipient, environment):
    partial = destination.with_name(destination.name + '.partial')
    if destination.exists() or partial.exists():
        raise ValueError('REFUSE_OVERWRITE')
    try:
        # Error streams stay private and are not forwarded to chat, source or public logs.
        with tempfile.TemporaryFile() as errors:
            producer = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=errors, env=environment)
            try:
                consumer = subprocess.run(['gpg', '--batch', '--encrypt', '--recipient', recipient,
                                           '--output', str(partial)], stdin=producer.stdout,
                                          stdout=subprocess.DEVNULL, stderr=errors, env=environment)
            except BaseException:
                producer.terminate()
                producer.wait(timeout=10)
                raise
            finally:
                producer.stdout.close()
            code = producer.wait()
            if code or consumer.returncode:
                raise RuntimeError('ENCRYPTED_EXPORT_FAILED; check connectivity, permissions and recipient locally')
        os.replace(partial, destination)
    finally:
        partial.unlink(missing_ok=True)

def backup(directory, recipient, ssl_root_cert):
    if not re.fullmatch(r'[A-Fa-f0-9]{40}|[A-Fa-f0-9]{64}', recipient):
        raise ValueError('USE_A_VERIFIED_FULL_GPG_RECIPIENT_FINGERPRINT')
    if not sys.stdin.isatty():
        raise ValueError('LOCAL_INTERACTIVE_PASSWORD_PROMPT_REQUIRED')
    password = getpass.getpass('Supabase DB password (hidden, not saved in backup): ')
    if any(char in password for char in ('\n', '\r')):
        raise ValueError('PASSWORD_MUST_NOT_CONTAIN_LINE_BREAKS')
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ') + '-' + uuid.uuid4().hex[:6]
    folder = private_directory(directory / stamp, windows_acl_confirmed=True)
    environment = os.environ.copy()
    for key in ('PGPASSWORD', 'PGSERVICE', 'PGSERVICEFILE'):
        environment.pop(key, None)
    environment.update(PGHOST=SOURCE_HOST, PGPORT='5432', PGDATABASE='postgres', PGUSER=SOURCE_USER,
                       PGSSLMODE='verify-full', PGSSLROOTCERT=ssl_root_cert,
                       PGAPPNAME='baeruri-private-backup',
                       PGOPTIONS='-c default_transaction_read_only=on -c lock_timeout=5000 -c statement_timeout=600000')
    records = []
    with tempfile.TemporaryDirectory(prefix='.credentials-', dir=folder) as temporary:
        passfile = pathlib.Path(temporary) / 'pgpass'
        escaped = password.replace('\\', '\\\\').replace(':', '\\:')
        passfile.write_text(f'{SOURCE_HOST}:5432:postgres:{SOURCE_USER}:{escaped}\n')
        passfile.chmod(0o600)
        del password, escaped
        environment['PGPASSFILE'] = str(passfile)
        for name, command in export_commands():
            output = folder / name
            encrypt_export(command, output, recipient, environment)
            records.append({'file': name, 'sha256': hashlib.sha256(output.read_bytes()).hexdigest(), 'bytes': output.stat().st_size})
    manifest = {'project': 'zbdnvdjleipnrprpwqyd', 'sourceVersionMajor': 17,
                'startedAtUtc': stamp.split('-')[0], 'finishedAtUtc': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                'files': records, 'restoreVerified': False,
                'notes': 'Archive completion is not restore verification. Raw managed-schema/role import needs a compatible isolated Supabase target.'}
    (folder / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print('ENCRYPTED_BACKUP_CREATED; restoreVerified=false; private location:', folder)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--execute', action='store_true')
    parser.add_argument('--output-dir')
    parser.add_argument('--low-load-confirmed', action='store_true', help='Operator confirmed low-load backup window; never run during unresolved CPU warning')
    parser.add_argument('--recipient', help='Verified full GPG public-key fingerprint; not a password')
    parser.add_argument('--ssl-root-cert', default='system', help='Trusted CA file or PG17 system trust; never disables TLS verification')
    parser.add_argument('--windows-private-dir-confirmed', action='store_true')
    args = parser.parse_args()
    readiness = prerequisites()
    print(json.dumps(readiness, ensure_ascii=False))
    if not args.execute:
        return
    if any(value in ('MISSING', 'ERROR', 'REQUIRES_POSTGRESQL_17') for value in readiness.values()):
        raise ValueError('INSTALL_FREE_POSTGRESQL_17_CLIENTS_AND_GNUPG_FIRST')
    if not args.low_load_confirmed:
        raise ValueError('CONFIRM_A_LOW_LOAD_BACKUP_WINDOW_FIRST')
    if not args.output_dir or not args.recipient:
        raise ValueError('PRIVATE_OUTPUT_DIRECTORY_AND_RECIPIENT_REQUIRED')
    previous_umask = os.umask(0o077)
    try:
        directory = private_directory(args.output_dir, args.windows_private_dir_confirmed)
        backup(directory, args.recipient, args.ssl_root_cert)
    finally:
        os.umask(previous_umask)

if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        # Generic only; libpq connection strings/passwords and query text are never printed.
        print('BACKUP_NOT_VERIFIED:', type(error).__name__, str(error) if isinstance(error, ValueError) else 'export failed; inspect privately', file=sys.stderr)
        sys.exit(1)
