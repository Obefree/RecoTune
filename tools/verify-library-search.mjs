import assert from 'node:assert/strict';
import { source } from './test-source.mjs';
import { handleChordSearchRequest } from './chord-fetch/chordSearch.mjs';

const { prepareOfflineCatalog, loadOfflineCatalogSong } = source('../src/catalog/offlineCatalog.ts');
const { searchLibrary, prepareSearchTitles, indexSong } = source('../src/catalog/librarySearch.ts');
const { extractChordSequence } = source('../src/utils/chordProgression.ts');
const { chordSymbolToMidiNotes, matchesPracticeChord } = source('../src/utils/melodyChords.ts');
const { transposeChordProText } = source('../src/utils/chordTranspose.ts');
const { resolveChordShape } = source('../src/data/chordShapeResolve.ts');
const { getBasicChordCatalog } = source('../src/data/basicChordCatalog.ts');
const { isVerifiedChordProLyrics } = source('../src/utils/chordLyricsNormalize.ts');

const local = await prepareOfflineCatalog();
const titles = await prepareSearchTitles();
const keys = new Set([...local, ...titles].map(s => indexSong(s).key));
assert(keys.size > local.length + 3500);
const first = searchLibrary('крови кино группа', local, [], titles)[0];
assert.equal(first.artist, 'Кино');
assert.equal(first.title, 'Группа крови');
assert(isVerifiedChordProLyrics(loadOfflineCatalogSong(first.id).lyrics));
for (const q of ['Группа крови', 'Gruppa krovi', 'uheggf rhjdb']) {
  assert(searchLibrary(q, local, [], titles).some(s => s.id === first.id), q);
}
assert(searchLibrary('Кино', local, [], titles).length > 80);
const online = { ...first, id: 'remote_pesni_gruppa-krovi', chordProVerified: false, chords: '' };
const title = { ...online, id: 'meta_test' };
assert.deepEqual(searchLibrary('Кино', [first], [online], [title]), [first]);
assert.deepEqual(searchLibrary('Кино', [], [online], [title]), [online]);
assert.deepEqual(searchLibrary('Кино', local, [], titles, song => song.id === first.id), [first]);
assert(searchLibrary('C5 D5', local).some(s => s.chords.includes('C5') && s.chords.includes('D5')));

assert.deepEqual(extractChordSequence('[С5]строка [d5]текст [F♯⁵]ещё'), ['C5', 'D5', 'F#5']);
assert.equal(transposeChordProText('[С5]music [D5]end', 2), '[D5]music [E5]end');
assert.deepEqual(chordSymbolToMidiNotes('D5'), [50,57]);
assert(matchesPracticeChord('C5','С5(V)'));
assert(!matchesPracticeChord('C','C5'));
const tunings = { guitar6:[40,45,50,55,59,64], guitar7:[35,40,45,50,55,59,64],
  mandolin:[55,62,69,76], bass4:[28,33,38,43], ukulele:[67,60,64,69] };
for (const [instrument, tuning] of Object.entries(tunings)) {
  const entries = getBasicChordCatalog(instrument).flatMap(s => s.entries);
  for (const [pc, root] of 'C C# D D# E F F# G G# A A# B'.split(' ').entries()) {
    const symbol = root + '5';
    assert(entries.some(e => e.name === symbol && e.label === 'квинта'));
    const { shape: { frets } } = resolveChordShape(instrument, symbol);
    const notes = frets.flatMap((f,i) => f < 0 ? [] : [(tuning[i]+f)%12]);
    assert.deepEqual([...new Set(notes)], [pc,(pc+7)%12], instrument + ' ' + symbol);
  }
}

// Stub only native dependencies and the network. Exercise the actual transport and parsers.
function mock(id, exports) {
  const filename=source.resolve(id);
  source.cache[filename]={filename,loaded:true,exports};
}
mock('expo-constants', { default: { expoConfig: { extra: {} } } });
mock('expo-file-system/legacy', { documentDirectory:'', getInfoAsync:async()=>({exists:false}) });
mock('../src/db/chordCache.ts',{ getChordCache:async()=>null, setChordCache:async()=>{},
  chordCacheToSongDetail:(data,provider,id)=>({...data,id,provider,chordProVerified:true}) });
const { getProviderSettings } = source('../src/providers/providerSettings.ts');
const { searchOnlineSource, searchSources } = source('../src/providers/remoteChordSearch.ts');
const { fetchOnDemandChordSheetAuto } = source('../src/providers/onDemandChordAuto.ts');
const settings = await getProviderSettings();
settings.chordFetchProxyUrl = 'https://proxy.example/api/fetch-chords';
settings.chordFetchProxyUserSet = true;
assert.deepEqual(searchSources({...settings, onDemandChordSource:'amdm'}), ['amdm']);
assert(!searchSources({...settings, enabled:{...settings.enabled,pesni_ru:false}}).includes('pesni_ru'));
const originalFetch = globalThis.fetch;
const requests = [];
try {
  const artist = { name:'Кино (Виктор Цой)', slug:'kino', id:1 };
  globalThis.fetch = async (url, init) => {
    requests.push(url);
    if (url.includes('amdm.ru/search/')) return new Response(
      '<table class="items"><tr><td class="artist_name"><a class="artist" href="/akkordi/kino/">Кино</a>' +
      '<a class="artist" href="/akkordi/kino/123/test/">Проверка</a></td></tr></table>');
    if (url.includes('ultimate-guitar.com')) throw Error('offline');
    if (url.includes('/search?')) return Response.json({artists:[artist],tracks:[]});
    if (url.includes('/artists/')) return Response.json({...artist, tracks:[{name:'Проверка',slug:'test-song'}]});
    if (url.endsWith('/tracks/test-song')) return Response.json({artist,name:'Проверка',slug:'test-song',
      text:'[C5]Первая строка [D5]текста\n[D5]Вторая [C5]строка\n[C5]Последняя [D5]строка'});
    assert(url.endsWith('/api/search-chords'));
    const { providers } = JSON.parse(init.body);
    assert.equal(providers.length, 1);
    if (providers[0] === 'ultimate_guitar') return new Response(null, {status:500});
    return Response.json({results:[{provider:'amdm', title:'Проверка',artist:'Кино',score:80}]});
  };
  const server = await handleChordSearchRequest({q:'Проверка'});
  assert.equal(server.status, 200);
  assert(server.payload.results.some(s => s.artist === 'Кино' && s.title === 'Проверка'));
  const signal = new AbortController().signal;
  const search = (source,q) => searchOnlineSource(source,q,settings,signal);
  await assert.rejects(search('ultimate_guitar','Кино'));
  assert.equal((await search('amdm','Кино'))[0].artist,'Кино');
  const rows = await search('pesni_ru','Кино');
  const count = requests.length;
  assert.equal((await search('pesni_ru','Кино Проверка'))[0].id, 'remote_pesni_test-song');
  assert.equal(requests.length,count);
  assert.equal(searchLibrary('Проверка Кино',[],rows)[0].title,'Проверка');
  const detail = await fetchOnDemandChordSheetAuto('Кино','Проверка',{slugHint:'test-song'});
  assert.equal(detail.provider, 'pesni_ru');
  assert.equal(requests.length, count+1);
  assert(isVerifiedChordProLyrics(detail.detail.lyrics));
  const cancel = new AbortController();
  cancel.abort();
  assert.deepEqual(await searchOnlineSource('amdm','отмена',settings,cancel.signal),[]);
  assert.equal(requests.length,count+1);
} finally { globalThis.fetch = originalFetch; }

console.log('verify-library-search OK', local.length, 'tabs,', keys.size, 'unique artist/title pairs, 60 power chord shapes');
