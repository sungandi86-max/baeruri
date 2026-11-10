import pathlib,tempfile,unittest
from migration_plan import plan_migrations
class MigrationPlanTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.repo=pathlib.Path(self.tmp.name)/'migrations';self.repo.mkdir()
        self.old=pathlib.Path(self.tmp.name)/'baseline';self.old.mkdir()
    def test_restored_version_is_applied_once(self):
        (self.repo/'01_original.sql').write_text('select 1;\n')
        (self.repo/'02_feature.sql').write_text('select 2;\n')
        (self.old/'01.sql').write_text('select 1;\n\n')
        plan,overlays=plan_migrations(self.repo,self.old)
        self.assertEqual([p.name for p in plan],['01_original.sql','02_feature.sql']);self.assertEqual(overlays,[])
    def test_old_source_fills_gap_in_original_order(self):
        (self.repo/'01_old.sql').write_text('select 1;');(self.repo/'03_feature.sql').write_text('select 3;')
        (self.old/'02.sql').write_text('select 2;')
        plan,overlays=plan_migrations(self.repo,self.old)
        self.assertEqual([p.name for p in plan],['01_old.sql','02.sql','03_feature.sql']);self.assertEqual(overlays,['02'])
    def test_changed_restored_sql_is_rejected(self):
        (self.repo/'01_old.sql').write_text('select 1;');(self.old/'01.sql').write_text('select 9;')
        with self.assertRaisesRegex(ValueError,'differs'):plan_migrations(self.repo,self.old)
    def test_duplicate_version_is_rejected(self):
        (self.repo/'01_a.sql').write_text('select 1;');(self.repo/'01_b.sql').write_text('select 1;')
        with self.assertRaisesRegex(ValueError,'duplicate'):plan_migrations(self.repo,self.old)
if __name__=='__main__':unittest.main()
