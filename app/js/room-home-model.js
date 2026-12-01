// Practice home: pure model (no DOM, no network). Used by js/room-home.js in the browser and by api/tests/room-home.test.js.
// The "what needs doing today" numbers come straight from the board's own model (js/room-board-model.js), so the home screen and the board can never disagree.
(function (root, factory) {
  var m = factory(root.RoomBoardModel || (typeof require === 'function' ? require('./room-board-model.js') : null), root.RoomsRegistry || (typeof require === 'function' ? require('./rooms.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomHomeModel = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Board, Registry) {
  'use strict';
  // Status words by kind. The chip is words, never colour alone.
  var KIND_CHIP = { calculator: 'Works from your numbers', data: 'Reads your data', fixed: 'Overview only', guide: 'Plain-words guide' };
  var SAMPLE_CHIP = 'Sample data';

  // The 'Sample data' signal is the portal's own: a data response carries mock:true when the portal is in demo mode (the same flag js/room-board.js and the other tabs read).
  function isDemo(payload) { return !!(payload && payload.mock); }

  // Chips for one room. Only a room that reads data can be showing sample data; a calculator uses typed numbers and fixed copy is not data.
  function chipsFor(room, demo) {
    var chips = [{ key: 'kind', text: KIND_CHIP[room.kind] || 'Overview only' }];
    if (demo && room.kind === 'data') chips.push({ key: 'sample', text: SAMPLE_CHIP });
    return chips;
  }

  // What needs doing today: the board's headline for the same deadlines and the same clock. Nothing here is computed a second way.
  function today(deadlines, now) {
    var b = Board.buildBoard(deadlines, { now: now });
    return { todayText: b.todayText, total: b.total, count: b.headline.count, overdue: b.headline.overdue, due14: b.headline.due14, top: b.headline.top };
  }

  // Rooms grouped in the registry's order. The needs-you marker is attached only to a room whose signal is live and non-zero.
  function groups(rooms, groupList, opts) {
    opts = opts || {};
    var demo = !!opts.demo, t = opts.today || null;
    return groupList.map(function (g) {
      return { id: g.id, title: g.title, rooms: rooms.filter(function (r) { return r.group === g.id; }).map(function (r) {
        var needs = r.signal === 'deadlines' && t && t.count > 0 ? t.count + (t.count === 1 ? ' deadline needs you' : ' deadlines need you') : '';
        return { id: r.id, tab: r.tab, title: r.title, purpose: r.purpose, kind: r.kind, chips: chipsFor(r, demo), needs: needs };
      }) };
    });
  }

  // Registry checks used by the tests: every tab in exactly one group, once; every room's group exists; kinds are known.
  function problems(rooms, groupList, tabKeys) {
    var out = [], ids = groupList.map(function (g) { return g.id; }), seen = {};
    rooms.forEach(function (r) {
      if (ids.indexOf(r.group) === -1) out.push(r.id + ': unknown group ' + r.group);
      if (!KIND_CHIP[r.kind]) out.push(r.id + ': unknown kind ' + r.kind);
      if (seen[r.tab]) out.push(r.tab + ': listed twice');
      seen[r.tab] = true;
      if (tabKeys.indexOf(r.tab) === -1) out.push(r.tab + ': not a portal tab');
    });
    tabKeys.forEach(function (k) { if (!seen[k]) out.push(k + ': portal tab missing from the registry'); });
    return out;
  }

  return { DESK_TEXT: Registry.DESK_TEXT, KIND_CHIP: KIND_CHIP, SAMPLE_CHIP: SAMPLE_CHIP, isDemo: isDemo, chipsFor: chipsFor, today: today, groups: groups, problems: problems, ROOMS: Registry.ROOMS, GROUPS: Registry.GROUPS };
});
