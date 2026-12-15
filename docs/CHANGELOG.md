# Changelog

Краткий список релизных заметок. Подробности по темам — в [docs/features/README.md](./features/README.md).

## [Unreleased]

- [Расширен поиск песен, исправлены загрузка подборов и распознавание C5, D5 и других квинт](./features/2026-12-15-chord-search.md)

- [Клавиатура Android использует SoundPool и открывается с одной октавой](./features/2026-12-15-android-keys.md)

- [Встроены стереозаписи рояля с независимым звучанием клавиш и педалью](./features/2026-12-14-piano-samples.md)

- [Исправлен вылет при воспроизведении записей на Android, сглажена стрелка тюнера](./features/2026-12-14-playback-needle.md)

- [Исправлена сборка Android на Windows и проверка APK перед обновлением копии на рабочем столе](./features/2026-12-14-android-release.md)
- [Аккорды без наложения экранов, запуск записи и воспроизведение дорожек со сдвигом](./features/2026-12-14-chords-recording.md)

- [Тюнер, распознавание мелодий и аккордов, перенос записей в студию и сведение](./features/2026-12-13-audio-flow.md)

- **Пианино и тюнер:** готовый банк ударов вместо синуса на нажатии; визуал шкалы и графика возвращён. Голос не дёргает стрелку. См. [docs/features/2026-12-01-piano-tuner.md](./features/2026-12-01-piano-tuner.md).

- **Тюнер:** микрофон слушает сразу при открытии вкладки. См. [docs/features/2026-12-01-piano-tuner.md](./features/2026-12-01-piano-tuner.md).

- **Практика:** ряд аккордов больше не уезжает под чёрный блок после «назад». См. [docs/features/2026-12-01-practice-chord-row.md](./features/2026-12-01-practice-chord-row.md).

- **Expo SDK 58:** проект совпадает с Expo Go на телефоне, QR снова собирает приложение. См. [docs/features/2026-12-01-expo-sdk-58.md](./features/2026-12-01-expo-sdk-58.md).

- **База аккордов:** первая синхронизация с процентами, поиск по готовому индексу, шапка ниже выреза. См. [docs/features/2026-12-01-chords-db-load.md](./features/2026-12-01-chords-db-load.md).

- **Пианино и тюнер:** тембр как на сайте, меньше задержка стрелки, шкала заметнее. См. [docs/features/2026-12-01-piano-tuner.md](./features/2026-12-01-piano-tuner.md).

- **APK 1 Dec:** рабочий стол `RecoTune-latest-release.apk`, сборка тем же `RecoTune-Release.bat`. См. [docs/features/2026-12-01-chords-db-load.md](./features/2026-12-01-chords-db-load.md).

- **APK 29 Sep:** release arm64 с фиксом студии (URI + BT-мик) и каталогом **3609** (без фейкового 536, A-ha 8). `dist\RecoTune-release-arm64_2026-09-29_124052.apk` (~47 MB). См. [docs/features/2026-09-29-apk.md](./features/2026-09-29-apk.md).

- **Studio (Bluetooth-запись):** REC через BT-мик писал пустой файл — SCO не успевал, минус по A2DP сбивал гарнитуру. Ждём SCO после прогрева; пустой файл не кладём в сессию. См. [docs/features/2026-09-28-studio-bt-record.md](./features/2026-09-28-studio-bt-record.md).

- **Chords (фейковые табы / группы):** legacy 536 больше не в офлайн-каталоге; A-ha — 8 AmDm-табов вместо выдуманного Take On Me. Склейка A-ha/Aha, The Beatles/Beatles. См. [docs/features/2026-09-28-chords-fake-aha.md](./features/2026-09-28-chords-fake-aha.md).

- **Studio (запись дорожек):** после Stop файл терялся — `getURI()` был пустой из‑за обёртки expo-audio. URI сохраняется после unload. См. [docs/features/2026-09-26-studio-record-uri.md](./features/2026-09-26-studio-record-uri.md).

- **Chords (больше офлайн):** **3219** verified табов в APK (было 2634): докачка Queen/Radiohead/Coldplay… с pesni + AmDm. См. [docs/features/2026-09-20-more-chords.md](./features/2026-09-20-more-chords.md).

- **Chords (APK 11 Sep):** в сборке не находились табы (пустой URL без Metro); UI и каталог открывались с русского. English first, Vercel URL в extra, **2634** офлайн-таба в APK. См. [docs/features/2026-09-19-chords-en-apk.md](./features/2026-09-19-chords-en-apk.md).

- **Chords (лаги):** список и таб больше не пересчитывают весь каталог на каждый кадр. См. [docs/features/2026-09-09-chords-jank.md](./features/2026-09-09-chords-jank.md).

- **Пианино (практика):** детектор, метроном; hold без задержки и двойного удара, бас громче. См. [docs/features/2026-09-09-piano-practice.md](./features/2026-09-09-piano-practice.md).

- **Пианино:** отдельная вкладка «Ноты», не инструмент тюнера; крупные клавиши. См. [docs/features/2026-09-09-piano-tab.md](./features/2026-09-09-piano-tab.md).

- **Метроном / пианино:** клик — один луп (без наслоения), стоп сразу; в меню тюнера Piano — клавиатура C3–B4. См. [docs/features/2026-09-09-metro-piano-keys.md](./features/2026-09-09-metro-piano-keys.md).

- **Studio / тюнер (SDK 57 follow-up):** красный экран `ExpoMediaLibraryNext` (Expo Go) — Tuner/Studio/Media; эталон струны + компактный метроном. См. [docs/features/2026-09-09-studio-tuner-audio-fix.md](./features/2026-09-09-studio-tuner-audio-fix.md).

- **Expo SDK 57:** проект и сборщики под последний Expo Go; `expo-av` заменён на `expo-audio` + `expo-video`. См. [docs/features/2026-09-09-expo-sdk-57.md](./features/2026-09-09-expo-sdk-57.md).

- **Tuner / метроном:** тап по струне в тюнере звучит эталоном; клик в тюнере, практике, студии и Melody. В студии клик не пишется в файл дорожки. См. [docs/features/2026-09-09-tuner-notes-metronome.md](./features/2026-09-09-tuner-notes-metronome.md).

- **Chords (кнопки + зависание базы):** поиск в базе блокировал JS (smart-скор по 2569 песням) — пиллы и крестик «не жались». Локальный `filterSongsQuick`, metadata/шарды не грузятся при открытии вкладки. См. [docs/features/2026-08-26-chords-library-freeze-buttons.md](./features/2026-08-26-chords-library-freeze-buttons.md).
- **Chords (текст без аккордов рвался):** строка `[Am]     [E]` не склеивалась с куплетом, если аккордов меньше, чем слов; практика ломала перенос. Merge по колонкам/spread + абзац для строк без чипов; пиллы базы снова жмутся. См. [docs/features/2026-08-26-chords-lyric-merge-wrap.md](./features/2026-08-26-chords-lyric-merge-wrap.md).

- **Chords (поиск + списки):** поиск в базе был долгим (полные тексты + MusicBrainz + HTTP). Каталог без lyrics, сеть только при remote; пиллы Исполнители/Песни. См. [docs/features/2026-08-18-chords-library-browse.md](./features/2026-08-18-chords-library-browse.md).
- **Studio (овердаб ~830 мс):** прогрев плеера больше не утекает в запись (rewind на offset), пресет BT 700→280, ручная калибровка дорожки становится пресетом для следующей. См. [docs/features/2026-08-18-studio-overdub-latency-rewind.md](./features/2026-08-18-studio-overdub-latency-rewind.md).
- **Melody (распознавание):** кадры склеивались по времени RN, START не сбрасывал прошлый напев, медиана съедала короткие ноты. Движок ставит `t` сам, hop 32 мс, FFT 2048, STOP сразу в контур. См. [docs/features/2026-08-18-melody-recognition-contour.md](./features/2026-08-18-melody-recognition-contour.md).
- **Melody (PLAY timing):** без пола 200 мс, BPM-складка восьмых. См. [docs/features/2026-08-18-melody-sung-timing.md](./features/2026-08-18-melody-sung-timing.md).
- **Media (megaphone anti-howl):** петля колонка→mic→колонка — сдвиг частоты ~6 Гц + AEC + гейт на паузах. См. [docs/features/2026-08-17-mic-monitor-noise-gate.md](./features/2026-08-17-mic-monitor-noise-gate.md).
- **Chords (parsed DB):** прокси/Vercel сначала отдают pesni + кэш парсов с ПК. Pesni + overlay snapshot едут **в APK** (офлайн SQLite). Расширение: `npm run ingest-pesni-chords` (target 5000), `npm run chord-db:ingest-amdm`, `npm run chord-db:ingest-ug` (**только Chords**, строгий match). `npm run chord-db:publish` → snapshot. Прод: `https://recotune-chords.vercel.app/api/fetch-chords`. См. [docs/features/2026-08-17-parsed-chord-db.md](./features/2026-08-17-parsed-chord-db.md).
- **Media (phone library):** диктофон после Stop и студия после Merge→WAV копируются в альбом RecoTune на телефоне (переживают uninstall). SAVE ALL — для уже записанных. См. [docs/features/2026-08-17-save-recordings-share.md](./features/2026-08-17-save-recordings-share.md).
- **Chords (APK proxy):** в APK нет авто-Metro — URL в ⚙ (LAN `:8787` или HTTPS). Починен extra `chordFetchApiUrl`. См. [docs/features/2026-08-17-apk-proxy-url.md](./features/2026-08-17-apk-proxy-url.md).
- **Chords (fake tabs + Back + GitHub):** убраны выдуманные `C G Am F` и ложные `[Chorus]`; fetch больше не гоняет параллельный first-word match; pesni только при строгом score; список песен — in-tree overlay (не Android Modal-карточка); цепочка AmDm→UG→GitHub ChordPro→pesni. `RecoTune.bat` сам поднимает прокси `:8787` (AmDm/GitHub даже если Python UG не установлен). См. [docs/features/2026-08-17-chords-fake-back-github.md](./features/2026-08-17-chords-fake-back-github.md).
- **Chords (дубли песен + справочник аккордов):** «БАЗА ПЕСЕН»/поиск могли показывать одну песню дважды (легаси-сид vs bundled pesni.ru под разными id, напр. Blowin' in the Wind) — `dedupeSongRows()` в `listSongs()` схлопывает по артист+название (подтверждено 15 дублей в текущем bundle). Существующий полный справочник аккордов («СПРАВОЧНИК», ранее доступен только из открытой практики) теперь открывается и прямо из шапки списка песен — без нового экрана/данных. `npm run verify-song-library-dedupe`. См. [docs/features/2026-07-26-song-list-dedupe-basic-chords-access.md](./features/2026-07-26-song-list-dedupe-basic-chords-access.md).
- **Chords (wrong tabs + UI back):** Fix You и др. — отсечены ASCII/tab-дампы (`isTabArchiveDumpLyrics`), strict verified match (`findVerifiedCatalogMatch`), без fallback `C G Am F`; практика скрыта под модалкой списка, back → чистый список. D8. См. [docs/features/2026-07-26-chords-wrong-tabs-ui-back.md](./features/2026-07-26-chords-wrong-tabs-ui-back.md).
- **Chords (D22, phone + офлайн pesni):** bundled **1113** verified ChordPro (было 300), ~**1145** офлайн full tabs; фоновый импорт pesni-архива (не блокирует init), ingest `npm run ingest-pesni-chords` (resume → target 1200), meta `version:count`; прогресс/честные ошибки auto-fetch на телефоне. D8 без stubs. См. [docs/features/2026-07-20-chords-phone-scale.md](./features/2026-07-20-chords-phone-scale.md).
- **Media / live monitor:** режим «Микрофон → колонки» в Recorder — passthrough mic→выход через WebView + audio-сессия expo-av (playAndRecord); BT/AUX по системному маршруту (D14), честные лимиты латентности и Expo Go. См. [docs/features/2026-07-20-mic-live-monitor-bt.md](./features/2026-07-20-mic-live-monitor-bt.md).
- **Media / live monitor (эхо, латентность):** monitor — WebRTC AEC/NS, gain 0.55, VU off output path; подсказки про наушники. BT по-прежнему ~200+ ms. См. [docs/features/2026-07-20-mic-monitor-echo-latency.md](./features/2026-07-20-mic-monitor-echo-latency.md).

- **Chords (#3, офлайн-база):** жалоба «находит песни, но почти без аккордов». Корень: каталог ~5200 — metadata-only (D7), в seed ~32 verified таба, AmDm/UG требуют ПК-прокси, D8 блокирует fake. Добавлен **bundled архив 300 verified ChordPro** с pesni.ru (`assets/archive/pesni-chordpro.json` → SQLite при старте), ingest `npm run ingest-pesni-chords`, фильтр «ТАБЫ» ~332 офлайн. Честный `PROGRESSION_ONLY_HINT` для metadata без таба. См. [docs/features/2026-07-05-chords-pesni-archive-bundle.md](./features/2026-07-05-chords-pesni-archive-bundle.md).
- **Tuner (2 бага после запуска в Expo Go):** (1) целевая струна больше **не сваливается на нижнюю** у правильной/высокой ноты — подсветка идёт через `findNearestStringWithHysteresis` с закоммиченной целью (`committedStringRef`), держится пока настраиваешь и меняется только при явном переходе (раньше `findNearestString` считался каждый кадр без гистерезиса по «гуляющей» частоте, а октавная свёртка `centsToStringTarget` мапила гармонику на чужую струну). (2) убрана «каша»/дёрганье графика и стрелки — октавные ошибки детектора (×2, ÷2), которые держались несколько кадров и травили `smoothMidi` (одно-кадровый outlier ловил только первый кадр), теперь **сворачиваются** на отслеживаемую высоту (±1.5 полутона, без лага); график переведён на тот же `smoothMidi`, что и стрелка — убран второй EMA `CHART_MIDI_EMA` (**один** путь сглаживания, D13). `npm run verify-tuner-display`. См. [docs/features/2026-07-05-tuner-string-hysteresis-octave-fold.md](./features/2026-07-05-tuner-string-hysteresis-octave-fold.md).
- **Studio (задержка записи, #5):** фикс «ставишь задержку X, а следующую дорожку надо сдвигать на 2X, и то через раз». Двойного применения сохранённого `offsetMs` не было — двоилась **латентность на входе записи**: бэкинг запускался `playAsync()` (без ожидания), а `rec.startAsync()` стартовал сразу, и микрофон писал ещё и «холодный старт» плеера (≈ величина самой задержки) поверх латентности железа. Компенсировался только `prerollMs` → приходилось руками ставить ~2×; холодный старт плавал → «иногда норм, иногда снова удвоить». Фикс: запись стартует **только после того, как бэкинг реально зазвучал** (`waitForPlaybackStart`, потолок 500 мс), холодный старт не пишется, остаётся 1× латентность железа, которую и компенсирует единственный `offsetMs = prerollMs`. Одно место владеет компенсацией; правка внутри `recordTrack`, без второго пути. См. [docs/features/2026-07-05-studio-record-latency-double-fix.md](./features/2026-07-05-studio-record-latency-double-fix.md).
- **Melody (странное распознавание + воспроизведение, #4):** убрана причина «то хорошо, то плохо от прогона к прогону» — мелодия гоняла **два** детектора (контур `melodyTranscription` + классику `SungNoteDetector`) и **скрыто переключалась** между ними по порогу уверенности, а у них разный timebase. Схема схлопнута в **одну** (контур = source of truth, D15): убран `recognitionMode`, флип по `isTranscriptionConfidenceOk` и живой `SungNoteDetector` из `useSungNoteHistory` (детектор остаётся только в Тюнере). Такты/продолжительность выровнены — нотный стан и PLAY индексируются 1:1 с сегментами (`buildStaffPlaybackTimings` без лишней группировки 60 ms). Фикс слияния: короткая **другая** нота между двумя одинаковыми (`A–C–A`) больше не поглощается в `absorbShortFragments`. `npm run verify-melody-transcription`. См. [docs/features/2026-07-05-melody-single-path-timebase-merge.md](./features/2026-07-05-melody-single-path-timebase-merge.md).
- **Expo Go: gate вместо синего экрана при отсутствии ExponentAV:** в Expo Go **SDK 55+** `expo-av` убран из клиента → `requireNativeModule('ExponentAV')` бросал при статическом импорте `TunerScreen`. Фикс: проверка `requireOptionalNativeModule('ExponentAV')` до загрузки табов, lazy `React.lazy` для экранов с audio, честный `ExpoAvRequiredScreen` вместо краша; в SDK 54 Expo Go старт должен работать (expo-av + `expo-font ~14.0.12`). Bat: `npx expo start -c` на 8081, без `--offline` по умолчанию. См. [docs/features/2026-06-28-expo-go-startup-gate-lazy-tabs.md](./features/2026-06-28-expo-go-startup-gate-lazy-tabs.md).
- **Краш на телефоне (синий/пустой экран после долгой загрузки):** `@expo/vector-icons` тянул `expo-font` по открытому диапазону `>=14.0.4`, и npm поднимал на верхний уровень `expo-font@55.0.7` вместо нужной под SDK 54 `14.x`. JS 55-й версии вызывал несовместимый нативный API шрифтов, а `Ionicons` рендерятся в таб-баре на первом кадре → рантайм-краш сразу после загрузки бандла (бандл и `tsc` при этом чистые). Фикс: `expo-font` зафиксирован прямой зависимостью `~14.0.12`, дубликат схлопнут. Follow-up: выровнены патч-версии под SDK 54 (`expo` 54.0.34→54.0.35, `expo-file-system` 19.0.22→19.0.23), `android.usesCleartextTraffic` перенесён из `app.json` в `expo-build-properties` (`app.config.js`) — убран config-эррор схемы, http к локальным прокси в сборках сохранён. См. [docs/features/2026-06-27-expo-font-version-mismatch-blue-screen-fix.md](./features/2026-06-27-expo-font-version-mismatch-blue-screen-fix.md).
- **Dev (`npm start` на Windows):** фикс «не запускается через экспо» — `dev-all.mjs`/`chords-dev.mjs`/`stems-dev.mjs` спавнили `node.exe` с `shell:true`, и `cmd.exe` ломался на пробеле в `C:\Program Files\nodejs` (`'C:\Program' is not recognized`). chord-dev падал с кодом 1 → `&&` обрывал цепочку → `expo start` не запускался. Убран лишний `shell` (node спавним по абсолютному пути, шелл не нужен). Теперь `npm start` доходит до Metro. Для разработки только на телефоне без локальных серверов — `npm run start:expo`.
- **Chords (дубль-экран аккордов):** убран артефакт «второй экран аккордов в старом лекале». На результате вкладки **НАЙТИ** для песни из библиотеки больше не рендерится отдельный лист «аккорды над словами» (`ChordLyricsLine`) без zoom/транспонирования/immersive/автоскролла — аккорды смотрятся только в **Практике** (кнопка «В практику с аккордами»). Удалён мёртвый стиль `resultChordedLyrics`; `ChordLyricsLine` остался единственным рендером аккордов. Обычный текст (lyrics.ovh) показывается как раньше. См. [docs/features/2026-06-25-find-result-duplicate-chord-sheet-removed.md](./features/2026-06-25-find-result-duplicate-chord-sheet-removed.md).
- **Chords (Практика, «Назад»):** фикс «жму назад из песни — экран дёргается и переключается на странное». Аппаратный back из выбранной песни теперь одним нажатием детерминированно сбрасывает immersive/таб-бар, очищает выбор и **открывает список песен** (раньше 2-е back очищало песню, но оставляло пустой экран без списка). Убраны мёртвая ветка «показать панель по back» и лишние deps. См. [docs/features/2026-06-25-chords-back-return-to-song-list.md](./features/2026-06-25-chords-back-return-to-song-list.md).
- **Chords (Практика, раскладка):** фикс «сначала на весь экран, потом маленький кусок аккордов + чёрная зона». `minHeight` колонки текста (`practiceLyricsStack`) клампится к реально доступной высоте тела практики — `windowH * 0.76` больше не превышает flex-родителя и не выталкивает текст за экран на Android. См. [docs/features/2026-06-25-chords-practice-fullscreen-black-void-fix.md](./features/2026-06-25-chords-practice-fullscreen-black-void-fix.md).
- **Chords (источники табов + нотация H):** зафиксирован поток — **AmDm/UG основные** (скрап+парс на сервере: ПК-прокси сейчас, VPS по одному `EXPO_PUBLIC_CHORD_FETCH_URL` потом), **pesni.ru только тихий backup** с телефона, когда сервера нет. Починена запись **H/Hm** (немецкая B): `[A-H]` в `chordLyricsNormalize` / `chordProgression` / `chordTranspose` (H→B), как в серверном `chordLayout.mjs` — раньше H/Hm терялись и таб мог не пройти verified-проверку. Backup надёжнее: dedent pesni-текста + понижение каверов/пародий (берётся оригинал). Цепочка/дефолты/UI не трогали. См. [docs/features/2026-06-24-chord-sourcing-phone-fallback-h-notation.md](./features/2026-06-24-chord-sourcing-phone-fallback-h-notation.md).
- **Melody (распознавание нот):** фикс «частоты доходят, но ноты не распознаются» — диапазон кадра выровнен с движком (80–1000 → **70–1200 Hz**, высокие/низкие ноты больше не теряются), добавлен **energy-onset** разрез повторов одной высоты (`C-C-C` → отдельные ноты), смягчены пороги коротких нот (`minSegmentMs` 165→110), под графиком видно `голос N` (voiced-кадры). См. [docs/features/2026-06-24-melody-recognition-onset-range.md](./features/2026-06-24-melody-recognition-onset-range.md).
- **Chords (большая ревизия парсера/поиска):** аккорды теперь выравниваются над слогами (общий конвертер `chordLayout.mjs`, колоночный разбор), убран мусор `/div>`, поиск берёт только реальные результаты `table.items` (нет ложных совпадений), каверы/пародии понижены, честное «не найдено», UG (ultimate-api) проходит валидацию, парсер быстрее (~60 с → <3 с). Удалён мёртвый `projectChordsOntoLyrics`. См. [docs/features/2026-06-24-chords-parser-search-revision.md](./features/2026-06-24-chords-parser-search-revision.md).
- **Tuner (глубокая ревизия):** адаптивный 1€-фильтр вместо стека rate-limit+EMA+spring (плавно и быстро без «убегания»), детект по диапазону выбранного строя, octave-guard в YIN, поддержка баса (E1/B0), confidence-gate. См. [docs/features/2026-06-24-tuner-oneeuro-octave-guard.md](./features/2026-06-24-tuner-oneeuro-octave-guard.md).
- **Studio:** фикс маршрута «Трубка» (затирался на воспроизведении), единый audio-сеттер (dedupe), кнопка «применить задержку ко всем дорожкам» (был мёртвый код), честный статус выбора микрофона, честный текст про AUX/BT (системный маршрут), компактные настройки в 3 секции, удалён мёртвый CSS. См. [docs/features/2026-06-24-studio-routing-latency-settings.md](./features/2026-06-24-studio-routing-latency-settings.md).
- **Android crash (14+):** `patch-package` для `react-native-music-control` и `expo-av` — `RECEIVER_NOT_EXPORTED` при `registerReceiver`. См. [docs/features/2026-06-01-android-receiver-crash-fix.md](./features/2026-06-01-android-receiver-crash-fix.md).
- **Android release audio:** Web Audio unlock/resume в Melody PLAY, ProGuard keep для expo-av/ExoPlayer, playback session в Video. См. [docs/features/2026-06-01-release-audio-playback.md](./features/2026-06-01-release-audio-playback.md).
- **Android layout:** таб-бар снова внизу после P7 — `SnippetAnalyzerEngine` не в flex-колонке с навигатором. См. [docs/features/2026-05-31-android-tabbar-layout-fix.md](./features/2026-05-31-android-tabbar-layout-fix.md).
- **P7 Melody / stem host:** лента напева (сниппет НАЙТИ + микрофон), `EXPO_PUBLIC_STEM_SERVER_URL` в AI Lab, версия **1.0.1**. См. [docs/features/2026-05-31-p7-melody-hum-stem-host.md](./features/2026-05-31-p7-melody-hum-stem-host.md).
- **P6 НАЙТИ / Studio:** подсказки по записи (BPM, тональность, напев, слабые кандидаты + metadata), Studio routing re-apply on focus; env `EXPO_PUBLIC_CHORD_FETCH_URL` / `EXPO_PUBLIC_STEM_SERVER_URL`. См. [docs/features/2026-05-31-p6-find-hints-studio-routing.md](./features/2026-05-31-p6-find-hints-studio-routing.md).
- **P5 каталог / НАЙТИ / Melody:** bundled metadata 5200 (+Мельница), `npm run append-metadata`; chroma+BPM из записи; «В STUDIO» после basic-pitch. См. [docs/features/2026-05-31-p5-metadata-recognition-studio.md](./features/2026-05-31-p5-metadata-recognition-studio.md).
- **Dev / AI Lab / НАЙТИ:** `npm start` поднимает :8787+:8788; честное распознавание по записи; импорт Demucs в Studio. См. [docs/features/2026-05-31-dev-all-p4-studio.md](./features/2026-05-31-dev-all-p4-studio.md).
- **Melody / из файла:** basic-pitch на ПК (`POST /transcribe`, :8788), кнопка «Из файла», PLAY по сегментам; без сервера — только микрофон. См. [docs/features/2026-05-31-basic-pitch-transcribe.md](./features/2026-05-31-basic-pitch-transcribe.md).
- **AI Lab / ДОРОЖКИ:** Demucs на ПК (`npm run stems:dev`, :8788), переключатель DSP (демо) vs Нейросеть (ПК), честные ошибки без фейковых stem. См. [docs/features/2026-05-31-stem-demucs-server.md](./features/2026-05-31-stem-demucs-server.md), [docs/stem-separate-local.md](./stem-separate-local.md).
- **Tuner:** усиленное сглаживание стрелки/ноты/Hz, outlier hold, UI ~10 Hz, EMA только для линии графика. См. [docs/features/2026-05-30-tuner-display-smoothing-v2.md](./features/2026-05-30-tuner-display-smoothing-v2.md).
- **Tuner:** dedupe — удалён мёртвый `useTuner`/WAV YIN, tuner WebView отдаёт raw Hz в `TunerPitchDisplay`, `ChartFreqStabilizer` только для Melody; план Choona в KB. См. [docs/features/2026-05-30-tuner-dedupe-choona-pipeline.md](./features/2026-05-30-tuner-dedupe-choona-pipeline.md).
- **Tuner:** фиксированное окно графика (12 с), убран лишний `ChartFreqStabilizer` на табе тюнера; стрелка на одном `TunerPitchDisplay`. См. [docs/features/2026-05-30-tuner-chart-rolling-window.md](./features/2026-05-30-tuner-chart-rolling-window.md).
- **Tuner:** гистерезис ноты и плавная стрелка без «убегания» вперёд; отдельный `TunerPitchDisplay`. См. [docs/features/2026-05-30-tuner-needle-note-hysteresis.md](./features/2026-05-30-tuner-needle-note-hysteresis.md).
- **Tuner:** быстрее стрелка и чувствительнее к тихому сигналу; профили стабилизатора отделены от Melody. См. [docs/features/2026-05-30-tuner-latency-sensitivity-fix.md](./features/2026-05-30-tuner-latency-sensitivity-fix.md).

- **Android release build:** `app.config.js` + `expo-build-properties` (minify/shrink/ProGuard survives prebuild), `metro.config.js` blocks `tools/`, `build-apk-release.bat` clears stale `app\build`, `docs/BUILD-ANDROID.md`, npm scripts `build:android:release` / `prebuild:android`.

### 2026-05-29

- **Chords / справочник:** кнопка «Справочник», полный список схем по инструменту (гитара/укулеле), резолв близких аккордов из песни. См. [docs/features/2026-05-29-chord-reference-dictionary.md](./features/2026-05-29-chord-reference-dictionary.md).
- **Chords / Практика:** zoom текста 30–190%, dev-подсказка при недоступном прокси, выравнивание аккорда над словом (Creep). См. [docs/features/2026-05-29-zoom-proxy-creep-layout.md](./features/2026-05-29-zoom-proxy-creep-layout.md).
- **Chords / База + Практика:** живой поиск AmDm+UG через прокси (`POST /search`), pinch/A± масштаб текста, транспонирование ±½ с сохранением на песню. См. [docs/features/2026-05-29-library-search-zoom-transpose.md](./features/2026-05-29-library-search-zoom-transpose.md).
- **Media / SeekBar + Melody:** стабильный scrub (refs + pageX, lock thumb), cooldown status в видео; плавный график голоса (`smoothCenterMidi`, `chartFrequency`). См. [docs/features/2026-05-29-seek-scrub-pitch-tracker-fix.md](./features/2026-05-29-seek-scrub-pitch-tracker-fix.md).

### 2026-05-28

- **Media / Видео:** стабильный scrub (общий `SeekBar`), один плеер без двойных контролов, fullscreen без seg bar. См. [docs/features/2026-05-28-video-player-scrub-fullscreen.md](./features/2026-05-28-video-player-scrub-fullscreen.md).
- **Chords / авто полностью:** probe прокси, цепочка AmDm → UG → pesni.ru с телефона, `npm start` поднимает dev-stack, упрощён ⚙. См. [docs/features/2026-05-28-auto-chord-full-automatic.md](./features/2026-05-28-auto-chord-full-automatic.md).
- **Chords / UG:** табы через vendored [ultimate-api](https://github.com/joncardasis/ultimate-api) (Flask `:5000`), поиск в Node; `npm run dev-stack`. См. [docs/features/2026-05-28-ultimate-api-ug-integration.md](./features/2026-05-28-ultimate-api-ug-integration.md).
- **Chords / dev-proxy:** fix chord-marker validation (`[G]`, `[Am]`), перезапуск прокси после pull, dev-ошибки от API. См. [docs/features/2026-05-28-chord-fetch-validate-restart.md](./features/2026-05-28-chord-fetch-validate-restart.md).
- **Chords / AmDm + UG:** авто-табы AmDm → Ultimate Guitar, pesni.ru выкл по умолчанию (лимиты API), короткое «Не найдено», улучшен scoring AmDm. См. [docs/features/2026-05-28-amdm-ug-pesni-off.md](./features/2026-05-28-amdm-ug-pesni-off.md).
- **Chords / UG + поиск:** парсер UG в `dev-proxy`, подгрузка результатов поиска при скролле. См. [docs/features/2026-05-28-ug-priority-search-scroll.md](./features/2026-05-28-ug-priority-search-scroll.md).
- **Chords / авто-табы:** без ручного выбора источника — цепочка pesni.ru → AmDm, поиск всегда с pesni.ru. См. [docs/features/2026-05-28-auto-chord-source-chain.md](./features/2026-05-28-auto-chord-source-chain.md).
- **Chords / pesni.ru:** поиск и on-demand табы по HTTPS (без ПК-прокси), кэш SQLite, fallback AmDm. См. [docs/features/2026-05-28-pesni-ru-api.md](./features/2026-05-28-pesni-ru-api.md).
- **Chords / AmDm:** несколько кандидатов с поиска, сверка исполнителя на странице, понятные ошибки, этапы «Ищем… / Проверяем…», гид [docs/guides/chords-search-and-tabs-ru.md](./guides/chords-search-and-tabs-ru.md). См. [docs/features/2026-05-28-amdm-chord-fetch-smart-resolve.md](./features/2026-05-28-amdm-chord-fetch-smart-resolve.md).
- **Chords / База + Практика + НАЙТИ:** быстрый metadata-поиск (SQL `LIKE`), честные бейджи и сниппеты («прогрессия, не таб»), практика только verified ChordPro, lyrics.ovh без fake-аккордов. См. [docs/features/2026-05-28-search-chords-studio-background-rec.md](./features/2026-05-28-search-chords-studio-background-rec.md).
- **Studio / Recorder:** запись продолжается в фоне (`staysActiveInBackground`, `AppState`, Android `FOREGROUND_SERVICE_MICROPHONE`). См. тот же файл.
- **Studio / Recorder / Player:** фон REC v2 (keep-awake, guard mic, Expo Go hint), ползунок без отскока (seek → resume, шаг 100 ms). См. [docs/features/2026-05-28-background-rec-seek-scrub-v2.md](./features/2026-05-28-background-rec-seek-scrub-v2.md).

### 2026-05-25

- **Melody / график:** фиксированный `layoutOriginTs`, time-based cap скролла, raw→stabilizer (без двойного EMA) — playhead не «убегает» после ~1 с. См. [docs/features/2026-05-25-melody-chart-scroll-origin-fix.md](./features/2026-05-25-melody-chart-scroll-origin-fix.md).
- **Melody:** плавная трассировка при записи, без рывка последней точки при STOP, контур на глиссандо. См. [docs/features/2026-05-25-melody-chart-glide-recognition.md](./features/2026-05-25-melody-chart-glide-recognition.md).
- **Tuner / График:** стабильная ось X (`layoutOriginTs`), отдельное сглаживание трассировки и tuner voiced-gate; стрелка ¢ без изменений. См. [docs/features/2026-05-25-tuner-chart-stable.md](./features/2026-05-25-tuner-chart-stable.md).
- **Tuner:** восстановлен нижний ряд открытых струн (подсветка ближайшей); хроматическая стрелка без изменений. См. [docs/features/2026-05-25-tuner-strings-row-restore.md](./features/2026-05-25-tuner-strings-row-restore.md).
- **Chords / База + AmDm + Практика:** прогрессия в строках списка, каталог по умолчанию (не только избранное), парсер AmDm без HTML в начале, табулатура в одну строку. См. [docs/features/2026-05-25-library-amdm-tab-lines.md](./features/2026-05-25-library-amdm-tab-lines.md).

### 2026-05-24

- **Chords / Практика:** стабильная высота/ширина колонки аккорда (A vs Am) в `ChordLyricsLine`. См. [docs/features/2026-05-24-chord-a-layout-stable.md](./features/2026-05-24-chord-a-layout-stable.md).
- **Chords / База + Практика:** поиск только по relevance (без preview-каталога); свайп текста — RNGH ScrollView, без `scrollTo` на normalize. См. [docs/features/2026-05-24-library-search-scroll-fix.md](./features/2026-05-24-library-search-scroll-fix.md).
- **Chords / Практика:** свайп текста при выкл. авто (без лишнего `scrollTo`/MIC); аккорд **A** в нормализации и UI. См. [docs/features/2026-05-24-practice-scroll-chord-a.md](./features/2026-05-24-practice-scroll-chord-a.md).
- **Chords / База песен:** без «двойного» предвыбора чипов, модал только без песни в практике, подпись ТАБЫ. См. [docs/features/2026-05-24-library-preselection-ux.md](./features/2026-05-24-library-preselection-ux.md).
- **Chords / База песен:** по умолчанию только избранное; поиск по каталогу без подмешивания несовпавших builtin. См. [docs/features/2026-05-24-library-favorites-default-search.md](./features/2026-05-24-library-favorites-default-search.md).
- **Chords / Практика:** только проверенный ChordPro (builtin ~32 + AmDm); без склейки прогрессии на текст, без `LYRICS_DB` в практике. См. [docs/features/2026-05-24-verified-chordpro-practice.md](./features/2026-05-24-verified-chordpro-practice.md).
- **Chords / табы AmDm:** по умолчанию прокси на ПК (`npm run dev-proxy`), Vercel опционален; Metro :8787 важнее app.json. См. [docs/chord-fetch-local-proxy.md](./chord-fetch-local-proxy.md), [docs/features/2026-05-24-chord-fetch-pc-proxy-default.md](./features/2026-05-24-chord-fetch-pc-proxy-default.md).
- **Chords / табы онлайн:** поле URL в ⚙, проверка Creep, ошибки в пустом экране, нормализация Vercel/dev-proxy, Android cleartext. См. [docs/features/2026-05-24-chord-fetch-url-ux.md](./features/2026-05-24-chord-fetch-url-ux.md).
- **Pitch-графики (Tuner / Chords):** parity с Melody — `timeAxis`, voiced throttle 100 ms, playhead. См. [docs/features/2026-05-24-pitch-chart-parity-tuner-chords.md](./features/2026-05-24-pitch-chart-parity-tuner-chords.md).
- **Melody график:** ось X по времени (px/ms), playhead без «разгона» за 30+ с. См. [docs/features/2026-05-24-melody-chart-time-axis.md](./features/2026-05-24-melody-chart-time-axis.md).
- **Chords / Практика:** стабильный свайп текста на Android — убраны touch-хендлеры с обёртки ScrollView, автопрокрутка не сбрасывает offset. См. [docs/features/2026-05-24-practice-lyrics-scroll-gesture-fix.md](./features/2026-05-24-practice-lyrics-scroll-gesture-fix.md).
- **Melody график:** playhead — нота больше не «убегает» вперёд (откат cap скролла 9 px, EMA 0.20). См. [docs/features/2026-05-24-melody-chart-playhead-regression-fix.md](./features/2026-05-24-melody-chart-playhead-regression-fix.md).
- **AI Lab / ДОРОЖКИ:** режимы **вокал** и **минус**, раскладка на весь экран, воспроизведение stem после разделения. См. [docs/features/2026-05-24-ailab-stems-playback-layout.md](./features/2026-05-24-ailab-stems-playback-layout.md).
- **Melody / Chords UX:** плавный график высоты (voiced-only, throttle, playhead ~57%), таймаут подгрузки табов 15 с, параллельный AmDm. См. [docs/features/2026-05-24-melody-chart-chords-ux.md](./features/2026-05-24-melody-chart-chords-ux.md).

### 2026-05-23

- **Chords:** поиск (раскладка RU/EN, metadata) и подгрузка табов — без stub-заглушек, подсказки proxy/Vercel, AmDm multi-query. См. [docs/features/2026-05-23-chord-search-fetch-reliability.md](./features/2026-05-23-chord-search-fetch-reliability.md).
- **Chords / Практика:** надёжный свайп текста — `delayPressIn` на аккордах, View вместо nested ScrollView, стоп авто при касании. См. [docs/features/2026-05-23-practice-lyrics-finger-scroll.md](./features/2026-05-23-practice-lyrics-finger-scroll.md).

### 2026-05-22

- **Chords / UX:** Android Back — стек оверлеев Chords; табы `history`; упрощена «База песен». См. [docs/features/2026-05-22-back-nav-library-filters.md](./features/2026-05-22-back-nav-library-filters.md).
- **Chords / Практика:** прокрутка текста и автопрокрутка — отдельная панель BPM, стоп при свайпе, без nested-scroll конфликта. См. [docs/features/2026-05-22-practice-lyrics-scroll-ux.md](./features/2026-05-22-practice-lyrics-scroll-ux.md).
- **Chords:** Creep chorus — runtime normalize (curly `I'm`, repair SQLite, mid-line UI). См. [docs/features/2026-05-22-creep-chorus-runtime-normalize.md](./features/2026-05-22-creep-chorus-runtime-normalize.md). `npm run verify-chord-normalize`.
- **Chords:** Creep chorus — аккорд не перед `I'm`, а на последнем слове (`But I'm a [G]creep`); merge `G` над connector-строкой. См. [docs/features/2026-05-22-creep-chorus-chord-placement.md](./features/2026-05-22-creep-chorus-chord-placement.md). `npm run verify-chord-normalize`.
- **Chords:** v2 нормализации текста (`stripSpuriousChordBrackets`, merge по числу слов) + база песен при фокусе вкладки. См. [docs/features/2026-05-22-chord-brackets-library-tab.md](./features/2026-05-22-chord-brackets-library-tab.md). `npm run verify-chord-normalize`.
- **UX batch (7 fixes):** dev overlays, search rank, chord brackets, auto tabs, НАЙТИ, pitch smooth, melody contour. См. [docs/features/2026-05-22-ux-fixes-batch.md](./features/2026-05-22-ux-fixes-batch.md).
- **Chords:** Vercel API табов, починка поиска, НАЙТИ без дубля каталога. См. [docs/features/2026-05-22-vercel-chord-api-nav-cleanup.md](./features/2026-05-22-vercel-chord-api-nav-cleanup.md), [docs/deploy-chord-api-vercel.md](./deploy-chord-api-vercel.md).
- **Chords:** авто URL прокси из Expo debugger host + UI без AmDm/UG/URL. См. [docs/features/2026-05-22-auto-chord-proxy-ui.md](./features/2026-05-22-auto-chord-proxy-ui.md).
- **Chords / Практика:** тихая подгрузка таба, ⚙ в шапке, без Alert «Нет источников». См. [docs/features/2026-05-22-practice-quiet-chord-load.md](./features/2026-05-22-practice-quiet-chord-load.md).
- **Chords:** основной поиск — «База» в Практике; НАЙТИ→Каталог без дубля. См. [docs/features/2026-05-22-practice-library-search-primary.md](./features/2026-05-22-practice-library-search-primary.md).
- **Chords / Практика:** модал «База песен» — список на всю высоту (flex-шапка + `FlatList`). См. [docs/features/2026-05-22-practice-library-modal-layout.md](./features/2026-05-22-practice-library-modal-layout.md).
- **Chords / каталог:** архив legacy 536 → `assets/archive/`, активный seed ~32; опциональный импорт в настройках; UI без build-строк. См. [docs/features/2026-05-22-legacy-catalog-archive.md](./features/2026-05-22-legacy-catalog-archive.md).
- **Chords / каталог:** поиск по bundled JSON без импорта 5000 в SQLite при открытии; опциональный офлайн-индекс. См. [docs/features/2026-05-22-metadata-on-demand-search.md](./features/2026-05-22-metadata-on-demand-search.md).
- **Melody:** MVP1 транскрипция по контуру кадров, PLAY из сегментов, переключатель контур/классика. См. [docs/features/2026-05-22-melody-transcription-mvp1.md](./features/2026-05-22-melody-transcription-mvp1.md).
- **Pitch / графики:** откат регрессии сглаживания (TunerEngine, Melody chart, EMA тюнера). См. [docs/features/2026-05-22-pitch-graph-smoothing-regression-fix.md](./features/2026-05-22-pitch-graph-smoothing-regression-fix.md).
- **Chords:** исправлен nested SQLite transaction при импорте metadata (mutex + retry UI). См. [docs/features/2026-05-22-chords-metadata-nested-tx-fix.md](./features/2026-05-22-chords-metadata-nested-tx-fix.md).
- **Chords / каталог D7:** MusicBrainz ingestion ≥5000 metadata tracks, bundled `chunk-*.json` до ~10 MB, `npm run ingest-metadata`. См. [docs/features/2026-05-22-metadata-musicbrainz-5000.md](./features/2026-05-22-metadata-musicbrainz-5000.md).
- **Chords:** поиск первым (НАЙТИ/каталог), SQLite metadata_tracks + bundled chunks, on-demand полный таб. См. [docs/features/2026-05-22-chords-search-first-metadata.md](./features/2026-05-22-chords-search-first-metadata.md).
- **Chords:** on-demand AmDm / Ultimate Guitar через прокси + feature flags (без скрапера в APK). См. [docs/features/2026-05-22-on-demand-chord-providers.md](./features/2026-05-22-on-demand-chord-providers.md).
- **Chords:** dev-proxy `tools/chord-fetch` — `npm run dev-proxy`, тест с телефона за 3 шага (README). UX: скролл к тексту после загрузки, ошибки с подсказками.
- **Chords / каталог:** бейджи контента, миграция builtin seed, открытие полной песни из SQLite + ChordPro-строки (~150 полных / ~386 прогрессия). См. [docs/features/2026-05-22-catalog-chord-lyrics-quality.md](./features/2026-05-22-catalog-chord-lyrics-quality.md).
- **Chords:** поиск в «База песен» и НАЙТИ→Каталог — init SQLite до запроса, debounce, подсказки. См. [docs/features/2026-05-22-chords-search-init-fix.md](./features/2026-05-22-chords-search-init-fix.md).
- **Chords / каталог UI:** nested SQLite fix, progress bar, баннер «Повторить», список и пустые состояния. См. [docs/features/2026-05-22-chords-catalog-ui-fix.md](./features/2026-05-22-chords-catalog-ui-fix.md).
- **Chords:** поиск не пустой при выключенном «Каталог» в настройках; кириллица (`лет`, `кино`); маркер `build: chord-v2` всегда в шапке.
- **Chords НАЙТИ:** AudD и `EXPO_PUBLIC_AUDD_TOKEN` удалены; офлайн каталог + модуль `src/recognition` (сниппеты, multi-signal roadmap). См. [docs/features/2026-05-22-local-recognition-no-audd.md](./features/2026-05-22-local-recognition-no-audd.md).
- **Chords:** библиотека Phase 2–4 — провайдеры, умный поиск, импорт/экспорт, сохранение из НАЙТИ. См. [docs/features/2026-05-21-chord-providers-phase2-4.md](./features/2026-05-21-chord-providers-phase2-4.md).

### 2026-05-21

- **Melody:** anti-noise / anti-slide фильтры детектора (портаменто, дыхание, повторы). См. [docs/features/2026-05-21-melody-detector-noise-slide-filter.md](./features/2026-05-21-melody-detector-noise-slide-filter.md).
- **Melody:** детектор нот v2 — YIN gate, midi voting, dual-path onset. См. [docs/features/2026-05-21-melody-detector-v2.md](./features/2026-05-21-melody-detector-v2.md).
- **Melody:** повторы одной ноты (акцент, PLAY, лента). См. [docs/features/2026-05-21-melody-repeat-notes-fix.md](./features/2026-05-21-melody-repeat-notes-fix.md).
- **Melody:** playhead и подсветка нот на стане при PLAY. См. [docs/features/2026-05-21-staff-playback-playhead.md](./features/2026-05-21-staff-playback-playhead.md).
- **Melody:** длительности PLAY, монотонные ts, legato. См. [docs/features/2026-05-21-melody-playback-timing-fix.md](./features/2026-05-21-melody-playback-timing-fix.md).
- **Melody:** PLAY по спетому темпу (ritmo), аккорды по фразам. См. [docs/features/2026-05-21-melody-rhythm-timing.md](./features/2026-05-21-melody-rhythm-timing.md).
- **Melody:** качество PLAY (ритм, ADSR, аккорды) и детектор нот. См. [docs/features/2026-05-21-melody-playback-quality.md](./features/2026-05-21-melody-playback-quality.md).
- **График:** скролл к началу, разнесение меток, zoom 2× на Melody. См. [docs/features/2026-05-21-chart-scroll-markers.md](./features/2026-05-21-chart-scroll-markers.md).
- **Melody:** двойной нотный стан (𝄞/𝄢), PLAY с подложкой аккордов. См. [docs/features/2026-05-21-dual-staff-chord-playback.md](./features/2026-05-21-dual-staff-chord-playback.md).
- **Melody:** PLAY (Web Audio), компактная шапка START/PLAY, скролл графика 120 точек. См. [docs/features/2026-05-21-melody-playback-layout.md](./features/2026-05-21-melody-playback-layout.md).
- **Тюнер / Мелодия:** прокручиваемая история на графике, подписи устойчивых нот (`SungNoteDetector`). См. [docs/features/2026-05-21-pitch-chart-history-markers.md](./features/2026-05-21-pitch-chart-history-markers.md).
- **Melody phase 2:** fit-to-key, diatonic chord strip, simple staff view, extended JSON. См. [docs/features/2026-05-21-melody-chords-staff.md](./features/2026-05-21-melody-chords-staff.md).
- **Melody workspace:** график высоты с метками нот, нумерованная последовательность, базовый анализ (тональность/ритм), сохранение JSON. См. [docs/features/2026-05-20-melody-recognition-page.md](./features/2026-05-20-melody-recognition-page.md).
- **Melody / Media tabs:** вкладка Melody для спетых нот; Recorder+Player+Video → Media (сегменты). Тюнер/Chords без ленты. См. [docs/features/2026-05-20-sung-notes-v2-tabs.md](./features/2026-05-20-sung-notes-v2-tabs.md).

### 2026-05-20

- **Release APK / Studio:** фикс краша и воспроизведения studio-треков — MediaControl no-op, audio mode, `file://` URI. См. [docs/features/2026-05-20-playback-crash-fix.md](./features/2026-05-20-playback-crash-fix.md).
- **Плеер / Recorder / Studio:** фоновое воспроизведение (`UIBackgroundModes` + `staysActiveInBackground`), lock screen и кнопки наушников через `react-native-music-control`. См. [docs/features/2026-05-20-background-headset-controls.md](./features/2026-05-20-background-headset-controls.md).
- **Expo Go:** снова запускается — lock screen/наушники отключены в Go, фон через `expo-av`; полные controls в dev build.
- **Плеер / Studio / Recorder:** перемотка — сначала позиция, seek при отпускании; микрофон BT в настройках. См. [docs/features/2026-05-20-seek-scrub-bt-mic.md](./features/2026-05-20-seek-scrub-bt-mic.md).
- **Тюнер:** фикс. высота экрана (нет сдвига при нотах), лучше высокие струны, переключатель RU/EN. См. [docs/features/2026-05-20-tuner-layout-high-notes-i18n.md](./features/2026-05-20-tuner-layout-high-notes-i18n.md).
- **Тюнер:** хроматический режим по умолчанию — нота + ¢, без привязки к струнам. См. [docs/features/2026-05-20-tuner-chromatic-mode.md](./features/2026-05-20-tuner-chromatic-mode.md).
- **Тюнер / Chords практика:** история спетых нот (onset + фильтр шума), EN по умолчанию. См. [docs/features/2026-05-20-sung-notes-history.md](./features/2026-05-20-sung-notes-history.md).

### 2026-05-19

- **Studio:** сведение WAV с теми же **offsetMs**, что Play all; **VOL** на дорожке (0…200%); кнопка **«МИНУС»** — импорт аудио как дорожка 1. См. [docs/features/2026-05-19-studio-mix-offset-minus-gain.md](./features/2026-05-19-studio-mix-offset-minus-gain.md).
- **Studio:** задержка **150** / **BT 700**; в **ВРУЧНУЮ** — все выходы (Система, Динамик, Трубка, Bluetooth, AUX) и микрофоны по группам (телефон, BT, AUX, USB). См. [docs/features/2026-05-19-studio-audio-routing.md](./features/2026-05-19-studio-audio-routing.md).
- **Studio:** компактный список сессий, ⚙ в шапке, модалка настроек с закреплённым «Закрыть». См. [docs/features/2026-05-19-studio-layout-settings-modal.md](./features/2026-05-19-studio-layout-settings-modal.md).
- **Тюнер:** стрелка и график относительно ближайшей **струны** строя, линия цели на графике, лучше высокие ноты (до 2 kHz). См. [docs/features/2026-05-19-tuner-string-target.md](./features/2026-05-19-tuner-string-target.md).
- **Chords:** снимок движка (baseline) + пороги тишины/уверенности, ноты только от аккорда. См. [baseline](./features/2026-05-19-chords-engine-baseline.md) · [tuning](./features/2026-05-19-chords-engine-tuning.md).
- **Chords НАЙТИ (этап A):** AudD+lyrics, аккорды из каталога, «В практику с аккордами». См. [docs/features/2026-05-19-chords-identify-stage-a.md](./features/2026-05-19-chords-identify-stage-a.md).
- **Studio:** список сессий на весь экран; при открытии проекта — компактный список сверху, дорожки на оставшуюся высоту (← назад к списку).

### 2026-05-18

- **Studio:** модалки настроек/экспорта — скрытие таб-бара на время, затемнение с закрытием по тапу, прокрутка длинного меню на низком экране, `onRequestClose` / `statusBarTranslucent`. См. [docs/features/2026-05-18-studio-settings-modal.md](./features/2026-05-18-studio-settings-modal.md).
- **Studio:** при Play all изменение тайминга дорожки (±offset) сразу пересобирает позиции всех `Audio.Sound` по текущему таймлайну, без остановки.
- **Chords LIVE:** компактная шапка текущего аккорда, список распознанных на `flex:1`, нижний док СТАРТ/В практику как у практики (`paddingBottom` + абсолютный бар), меньше пустого места.

### 2026-05-15

- **Тюнер:** сглаживание частоты и центов в RN, мягче анимация стрелки; в WebView — YIN по глобальному минимуму, медиана кадров, подавление скачков гармоники, порог RMS 0.006. См. [docs/features/2026-05-15-tuner-needle-stability.md](./features/2026-05-15-tuner-needle-stability.md).
- **Chords (практика):** док Мик/REC привязан к корневому контейнеру экрана, `paddingBottom` под док, прокручиваемая верхняя панель при тексте, `minHeight` для зоны текста, компактнее график при наличии текста. См. [docs/features/2026-05-15-chords-practice-layout.md](./features/2026-05-15-chords-practice-layout.md).
