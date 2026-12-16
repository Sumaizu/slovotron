const STATS_URL = 'https://gos-stats.smayztv.workers.dev';
const SITE = 'gamesonstream.ru';
const ROOM_RE = /^\d+$/;

export function playNote(game, settings, embedded, room) {
  if (!settings.channel || !ROOM_RE.test(room || '')) return null;
  return { game, channel: settings.channel, mode: settings.mini ? 'mini' : settings.webcam, place: embedded ? 'browser' : 'obs',
    room, bot: settings.chat_bot !== false };
}

function send(path, note, host) {
  if (!note || (host !== SITE && host !== 'www.' + SITE)) return false;
  fetch(STATS_URL + path, { method: 'POST', keepalive: true, body: JSON.stringify(note) }).catch(() => {});
  return true;
}

export function reportPlay(note, host = location.hostname) {
  return send('/hit', note, host);
}

export class PlayTracker {
  constructor(every, clock = () => Date.now() / 1000) {
    this.every = every;
    this.clock = clock;
    this.busy = false;
    this.last = -Infinity;
  }

  played() {
    this.busy = true;
    return this.clock() - this.last >= this.every;
  }

  take() {
    if (!this.busy) return false;
    this.busy = false;
    this.last = this.clock();
    return true;
  }
}

export function chatNote(game, settings, room, said) {
  if (!said || !settings.channel || settings.chat_bot === false || !ROOM_RE.test(room || '')) return null;
  return { game, channel: settings.channel, room, kind: said.kind, data: said.data };
}

export function reportChat(note, host = location.hostname) {
  return send('/event', note, host);
}

export function chatEvent(event) {
  if (event.type !== 'round_end' || !event.winner) return null;
  return { kind: 'победа', data: { round: event.round, word: event.word, nick: event.winner } };
}
