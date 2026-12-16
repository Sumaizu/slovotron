import { DEFAULTS, clean, fromQuery, toQuery } from '../../site/js/config.js';
import { PlayTracker, chatEvent, chatNote, playNote, reportChat, reportPlay } from '../../site/js/stats.js';
import { eq, no, test } from './harness.js';

test('настройки: значения по умолчанию', () => {
  eq(clean({}), DEFAULTS);
  eq(clean(null), DEFAULTS);
  eq(clean('мусор'), DEFAULTS);
  eq(clean([1, 2]), DEFAULTS);
  eq([DEFAULTS.backend, DEFAULTS.pause, DEFAULTS.hint_every, DEFAULTS.chat_commands], ['kontekstno', 20, 180, true]);
  no('accent' in DEFAULTS);
});

test('настройки: канал', () => {
  const channel = (value) => clean({ channel: value }).channel;
  eq(channel('  #Some_Streamer '), 'some_streamer');
  eq(channel('https://www.twitch.tv/Some_Streamer/'), 'some_streamer');
  eq(channel('twitch.tv/some_streamer?tab=chat'), 'some_streamer');
  eq(channel('@streamer'), 'streamer');
  eq(channel('два слова'), '');
  eq(channel('слишком_длинное_имя_канала_на_твиче'), '');
  eq(channel(null), '');
});

test('настройки: числа зажаты в пределы', () => {
  const s = clean({ pause: 1, hint_every: -3, volume: 500, reset_hour: 99, reset_hours: 0 });
  eq([s.pause, s.hint_every, s.volume, s.reset_hour, s.reset_hours], [5, 0, 100, 23, 1]);
  const high = clean({ pause: 100000, hint_every: 100000, volume: -5 });
  eq([high.pause, high.hint_every, high.volume], [600, 3600, 0]);
  eq(clean({ pause: '45', hint_every: 90.9 }).pause, 45);
  eq(clean({ hint_every: 90.9 }).hint_every, 90);
});

test('настройки: подсказка — выключена нулём, иначе не чаще раза в десять секунд', () => {
  eq([0, 1, 9, 10, 11, '0', '3'].map((value) => clean({ hint_every: value }).hint_every), [0, 10, 10, 10, 11, 0, 10]);
});

test('настройки: негодные значения заменяются обычными', () => {
  const s = clean({ pause: 'много', hint_every: null, volume: true, accent: 'красный', reset_mode: 'иногда',
    backend: 'свой' });
  eq(s, DEFAULTS);
  no('accent' in clean({ accent: '#AABBCC' }));
});

test('настройки: источник слов и сложность', () => {
  eq(clean({ backend: 'wordgun' }).backend, 'wordgun');
  eq(clean({ backend: 'wordgun', difficulty: ' Hard ' }).difficulty, 'hard');
  eq(clean({ backend: 'wordgun', difficulty: 'не то!' }).difficulty, '');
  eq(clean({ backend: 'kontekstno', difficulty: 'hard' }).difficulty, '');
  eq(clean({ difficulty: 'hard' }).difficulty, '');
});

test('настройки: флажки', () => {
  const off = clean({ chat_commands: 'false', sound: 'off', webcam: 'no', mini: '', chat: 0, side: false, bg: '' });
  eq([off.chat_commands, off.sound, off.webcam, off.mini], [false, false, 'none', false]);
  no('chat' in off || 'side' in off || 'bg' in off);
  const on = clean({ chat_commands: 'да', sound: true, webcam: 1, mini: 'да' });
  eq([on.chat_commands, on.sound, on.webcam, on.mini], [true, true, 'cam', true]);
});

test('настройки: окошко под вебку — без вебки, с вебкой, витубер; старые ссылки читаются', () => {
  eq(['none', 'cam', 'vtuber', 'VTuber', '0', '1', 'false', 'true', 'да', ''].map((webcam) => clean({ webcam }).webcam),
    ['none', 'cam', 'vtuber', 'vtuber', 'none', 'cam', 'none', 'cam', 'cam', 'none']);
  eq([clean({ webcam: true }).webcam, clean({ webcam: false }).webcam, clean({}).webcam], ['cam', 'none', 'cam']);
  eq([toQuery({ webcam: 'vtuber' }), toQuery({ webcam: 'none' }), toQuery({ webcam: 'cam' })],
    ['webcam=vtuber', 'webcam=none', '']);
  eq(fromQuery('?webcam=0').webcam, 'none');
});

test('настройки: расписание очистки таблицы победителей', () => {
  eq(['never', 'day', 'week', 'month', 'timer', 'год'].map((mode) => clean({ reset_mode: mode }).reset_mode),
    ['never', 'day', 'week', 'month', 'timer', 'never']);
});

test('настройки: чужие ключи отбрасываются', () => {
  const s = clean({ hints: false, hint_pause: 90, webhook_url: 'https://example.com', __proto__: { x: 1 } });
  eq(Object.keys(s).sort(), Object.keys(DEFAULTS).sort());
});

test('ссылка: в неё попадает только то, что отличается от обычного', () => {
  eq(toQuery({}), '');
  eq(toQuery({ channel: 'streamer' }), 'channel=streamer');
  eq(toQuery({ channel: 'streamer', pause: 20, hint_every: 0, accent: '#00ff88', webcam: 'none' }),
    'channel=streamer&hint_every=0&webcam=none');
  eq(toQuery({ backend: 'wordgun', difficulty: 'hard' }), 'backend=wordgun&difficulty=hard');
});

test('ссылка: настройки возвращаются из неё теми же', () => {
  const settings = clean({ channel: 'streamer', backend: 'wordgun', difficulty: 'hell', pause: 45,
    hint_every: 120, chat_commands: false, reset_mode: 'week', reset_hour: 3, reset_hours: 48, sound: false,
    volume: 35, webcam: 'vtuber', mini: true });
  eq(fromQuery('?' + toQuery(settings)), settings);
  eq(fromQuery(''), DEFAULTS);
  no('accent' in fromQuery('?embed=1&channel=Streamer&accent=%2312AB9F'));
  eq(fromQuery('?embed=1&channel=Streamer').channel, 'streamer');
});

test('статистика: отметка о запуске — только с каналом, его номером в Twitch и только с сайта gamesonstream.ru', () => {
  eq(playNote('slovotron', { channel: '', webcam: 'cam' }, false, '123'), null);
  eq(playNote('slovotron', { channel: 'some_one', webcam: 'cam' }, false, ''), null, 'нет номера — такого канала нет');
  eq(playNote('slovotron', { channel: 'some_one', webcam: 'vtuber' }, true, '123'),
    { game: 'slovotron', channel: 'some_one', mode: 'vtuber', place: 'browser', room: '123', bot: true });
  eq(playNote('slovotron', { channel: 'some_one', webcam: 'cam', chat_bot: false }, false, '123').bot, false, 'чат-бот Серука выключен галочкой');
  eq(playNote('slovotron', { channel: 'some_one', webcam: 'none' }, false, '123').place, 'obs');
  eq(playNote('slovotron', { channel: 'some_one', webcam: 'cam', mini: true }, false, '123').mode, 'mini');
  eq([reportPlay({ game: 'x' }, '127.0.0.1'), reportPlay({ game: 'x' }, 'sumaizu.github.io'), reportPlay(null, 'gamesonstream.ru')],
    [false, false, false]);
});

test('статистика: отметка — только когда в игре кто-то играл, и не чаще раза в 10 минут', () => {
  let now = 1000;
  const plays = new PlayTracker(600, () => now);
  eq(plays.take(), false, 'никто не играл — отметки нет');
  eq(plays.played(), true, 'первый игрок — отметка сразу');
  eq([plays.take(), plays.take()], [true, false]);
  now += 60;
  eq(plays.played(), false, 'через минуту — не сразу');
  now += 540;
  eq(plays.take(), true, 'а по таймеру — да');
  now += 600;
  eq(plays.take(), false, 'десять минут никто не играл — отметки нет');
});

test('чат-бот: оповещение о победе — слово и победитель; без победителя — молчит', () => {
  const said = chatEvent({ type: 'round_end', round: 2, reason: 'win', winner: 'Вася', word: 'костёр' });
  eq(said, { kind: 'победа', data: { round: 2, word: 'костёр', nick: 'Вася' } });
  eq(chatEvent({ type: 'round_end', round: 2, reason: 'skip', winner: '', word: 'костёр' }), null);
  eq(chatNote('slovotron', { channel: 'some_one', chat_bot: false }, '123', said), null, 'галочка «Чат-бот Серука» снята');
  eq(chatNote('slovotron', { channel: 'some_one' }, '', said), null, 'нет номера канала');
  eq(chatNote('slovotron', { channel: 'some_one' }, '123', null), null);
  eq(chatNote('slovotron', { channel: 'some_one', chat_bot: true }, '123', said), Object.assign({ game: 'slovotron', channel: 'some_one', room: '123' }, said));
  eq(reportChat({ game: 'x' }, '127.0.0.1'), false);
});
