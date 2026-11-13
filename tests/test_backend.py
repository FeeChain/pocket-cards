import copy,json,pathlib,sys,tempfile,unittest
from unittest.mock import patch
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'app'))
import serve
import local_art
FIXTURE=json.loads((pathlib.Path(__file__).parent/'sample-catalog.json').read_text())
class BackendTests(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory(); self.folder=pathlib.Path(self.temp.name)
  serve.atomic_json(self.folder/'catalog.json',FIXTURE);self.store=serve.LibraryStore(self.folder);self.lib=copy.deepcopy(FIXTURE['libraries'][0])
 def tearDown(self):self.temp.cleanup()
 def test_source_groups_never_rename_language_library(self):
  result=self.store.save_library(self.lib['id'],self.lib,self.lib['revision'])
  self.assertEqual(result['title'],self.lib['title']);self.assertEqual(result['collections'],self.lib['collections'])
  self.assertEqual(result['cards'],self.lib['cards'])
 def test_stale_edit_preserves_newer_revision(self):
  updated=self.store.save_library(self.lib['id'],self.lib,self.lib['revision']); before=self.store.read()
  with self.assertRaises(FileExistsError):self.store.save_library(self.lib['id'],self.lib,self.lib['revision'])
  self.assertEqual(self.store.read(),before)
 def test_failed_disk_replace_keeps_catalog(self):
  before=self.store.read()
  with patch.object(pathlib.Path,'replace',side_effect=OSError('disk full')):
   with self.assertRaises(OSError):self.store.save_library(self.lib['id'],self.lib,self.lib['revision'])
  self.assertEqual(self.store.read(),before)
 def test_backup_contains_original_catalog(self):
  self.store.save_library(self.lib['id'],self.lib,self.lib['revision'])
  backup=next((self.folder/'backups').glob('*.json'));self.assertEqual(json.loads(backup.read_text()),FIXTURE)
 def test_cannot_change_language(self):
  self.lib['language']='en'
  with self.assertRaises(ValueError):self.store.save_library(self.lib['id'],self.lib,self.lib['revision'])
  self.assertEqual(self.store.read(),FIXTURE)
 def test_function_words_skip_all_image_models(self):
  with patch.object(local_art,'status',side_effect=AssertionError('must not contact model')),patch.object(local_art.local_raster,'generate',side_effect=AssertionError('must not draw')):
   for word in ['的','且','因為','因为','the','because']:
    for model in ['local-z-image-turbo','qwen3.5:9b-mlx']:
     result=local_art.generate(word,model)
     self.assertTrue(result['textOnly']);self.assertNotIn('image',result)
if __name__=='__main__':unittest.main(verbosity=2)
