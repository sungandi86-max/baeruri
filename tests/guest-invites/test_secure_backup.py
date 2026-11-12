import importlib.util,os,pathlib,shutil,subprocess,sys,tempfile,unittest
ROOT=pathlib.Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('secure_backup',ROOT/'tools/secure_manual_backup.py')
backup=importlib.util.module_from_spec(spec);spec.loader.exec_module(backup)

class SecureDirectoryTests(unittest.TestCase):
 def test_git_directory_is_rejected(self):
  with tempfile.TemporaryDirectory() as folder:
   root=pathlib.Path(folder);(root/'.git').mkdir()
   with self.assertRaisesRegex(ValueError,'OUTSIDE_GIT'):backup.private_directory(root/'output')
 @unittest.skipIf(os.name=='nt','POSIX permission check')
 def test_shared_directory_is_rejected(self):
  with tempfile.TemporaryDirectory() as folder:
   path=pathlib.Path(folder);path.chmod(0o755)
   with self.assertRaisesRegex(ValueError,'OWNER_ONLY'):backup.private_directory(path)
 def test_archive_keeps_auth_data_and_grants_and_excludes_role_passwords(self):
  commands=dict(backup.export_commands())
  self.assertIn('--no-role-passwords',commands['roles.sql.gpg'])
  self.assertNotIn('--no-acl',commands['database.dump.gpg']);self.assertNotIn('--no-privileges',commands['database.dump.gpg'])
  self.assertFalse(any(v.startswith('--schema') or v.startswith('--exclude-schema') for v in commands['database.dump.gpg']))

@unittest.skipUnless(shutil.which('gpg'),'GnuPG required')
class EncryptedStreamTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temporary=tempfile.TemporaryDirectory();cls.root=pathlib.Path(cls.temporary.name)
  cls.home=cls.root/'gnupg';cls.home.mkdir(mode=0o700)
  cls.env=os.environ.copy();cls.env['GNUPGHOME']=str(cls.home)
  result=subprocess.run(['gpg','--batch','--pinentry-mode','loopback','--passphrase','','--quick-gen-key','BAERURI synthetic backup test','rsa2048','encr','1d'],env=cls.env,capture_output=True)
  if result.returncode:raise RuntimeError('synthetic GPG setup failed')
  result=subprocess.run(['gpg','--batch','--with-colons','--list-keys'],env=cls.env,capture_output=True,text=True,check=True)
  cls.fingerprint=next(line.split(':')[9] for line in result.stdout.splitlines() if line.startswith('fpr:'))
 @classmethod
 def tearDownClass(cls):
  if shutil.which('gpgconf'):subprocess.run(['gpgconf','--kill','gpg-agent'],env=cls.env,capture_output=True)
  cls.temporary.cleanup()
 def test_binary_stream_is_encrypted_and_roundtrips(self):
  output=self.root/'roundtrip.gpg';payload=b'SYNTHETIC_ONLY\x00\xffprivate-test-data'
  backup.encrypt_export([sys.executable,'-c',f'import sys;sys.stdout.buffer.write({payload!r})'],output,self.fingerprint,self.env)
  self.assertNotIn(payload,output.read_bytes())
  result=subprocess.run(['gpg','--batch','--decrypt',str(output)],env=self.env,capture_output=True,check=True)
  self.assertEqual(result.stdout,payload)
 def test_failed_dump_cannot_leave_a_completed_backup(self):
  output=self.root/'failed.gpg'
  with self.assertRaises(RuntimeError):backup.encrypt_export([sys.executable,'-c','import sys;sys.stdout.write("SYNTHETIC_PARTIAL");sys.exit(7)'],output,self.fingerprint,self.env)
  self.assertFalse(output.exists());self.assertFalse(output.with_name(output.name+'.partial').exists())
 def test_existing_archive_cannot_be_overwritten(self):
  output=self.root/'existing.gpg';output.write_bytes(b'keep')
  with self.assertRaisesRegex(ValueError,'REFUSE_OVERWRITE'):backup.encrypt_export([sys.executable,'-c','pass'],output,self.fingerprint,self.env)
  self.assertEqual(output.read_bytes(),b'keep')
if __name__=='__main__':unittest.main()
