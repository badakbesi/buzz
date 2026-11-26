import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeHandle,
  getInitialsFromHandle,
  validateRegisteredAuth,
  validateGuestAuth,
  computeGroupStats,
  parseSlashCommand,
  canEnterRoom,
  filterAllowedGuestStatus,
  formatCallDuration,
  shouldTriggerPttOnSpace,
  toggleVoiceLoungeParticipant,
  toggleMessageReaction,
  shouldSuppressNotificationToast,
  countUnreadNotifications,
  markNotificationsReadByTarget,
  isConsecutiveBubbleGroup,
  applyStreamViewModeToTabs,
} from './sessionLogic';
import { INITIAL_CONTACTS, INITIAL_NOTIFICATIONS, INITIAL_TABS } from '../mockData';

test('normalizeHandle strips leading @ and converts spaces to underscores', () => {
  assert.equal(normalizeHandle('@@Ratu Id!'), 'Ratu_Id');
  assert.equal(normalizeHandle('  Budi_Sby  '), 'Budi_Sby');
});

test('getInitialsFromHandle extracts deterministic 2-letter initials', () => {
  assert.equal(getInitialsFromHandle('@Ratu_Id'), 'RI');
  assert.equal(getInitialsFromHandle('Budi'), 'BU');
  assert.equal(getInitialsFromHandle(''), 'NC');
});

test('validateRegisteredAuth enforces handle and password length', () => {
  const badHandle = validateRegisteredAuth('@a', 'nusantara', false);
  assert.equal(badHandle.valid, false);

  const badPass = validateRegisteredAuth('@Ratu', '123', true);
  assert.equal(badPass.valid, false);

  const ok = validateRegisteredAuth('@Ratu_Id', 'nusantara', false);
  assert.equal(ok.valid, true);
  assert.equal(ok.sanitizedHandle, 'Ratu_Id');
});

test('validateGuestAuth validates temporary nickname without password', () => {
  assert.equal(validateGuestAuth('X').valid, false);
  const ok = validateGuestAuth('Tamu_Bandung');
  assert.equal(ok.valid, true);
  assert.equal(ok.sanitizedHandle, 'Tamu_Bandung');
});

test('computeGroupStats counts online and total non-blocked friends per group', () => {
  const stats = computeGroupStats(INITIAL_CONTACTS, 'Teman Nongkrong');
  assert.ok(stats.total >= 3);
  assert.ok(stats.online >= 2);
});

test('parseSlashCommand parses classic IRC commands accurately', () => {
  const slap = parseSlashCommand('/slap Budi_Sby');
  assert.equal(slap.isCommand, true);
  assert.equal(slap.command, 'slap');
  assert.equal(slap.argument, 'Budi_Sby');

  const regular = parseSlashCommand('Halo semuanya');
  assert.equal(regular.isCommand, false);
});

test('canEnterRoom verifies locked room password and allows unlocked rooms', () => {
  assert.equal(canEnterRoom(false, undefined, ''), true);
  assert.equal(canEnterRoom(true, 'nusantara', 'wrong'), false);
  assert.equal(canEnterRoom(true, 'nusantara', 'NUSANTARA'), true);
});

test('filterAllowedGuestStatus restricts guest initial status to online or invisible', () => {
  assert.equal(filterAllowedGuestStatus('invisible'), 'invisible');
  assert.equal(filterAllowedGuestStatus('busy'), 'online');
});

test('formatCallDuration formats seconds into MM:SS accurately', () => {
  assert.equal(formatCallDuration(0), '00:00');
  assert.equal(formatCallDuration(9), '00:09');
  assert.equal(formatCallDuration(84), '01:24');
  assert.equal(formatCallDuration(605), '10:05');
});

test('shouldTriggerPttOnSpace allows Space PTT only when not focused in text inputs', () => {
  assert.equal(shouldTriggerPttOnSpace(' ', 'DIV', false), true);
  assert.equal(shouldTriggerPttOnSpace(' ', 'BODY', false), true);
  assert.equal(shouldTriggerPttOnSpace(' ', 'TEXTAREA', false), false);
  assert.equal(shouldTriggerPttOnSpace(' ', 'INPUT', false), false);
  assert.equal(shouldTriggerPttOnSpace(' ', 'DIV', true), false);
  assert.equal(shouldTriggerPttOnSpace('Enter', 'BODY', false), false);
});

test('toggleVoiceLoungeParticipant adds and removes user ID cleanly', () => {
  const joinedRes = toggleVoiceLoungeParticipant(['u-budi', 'u-nadia'], 'me');
  assert.equal(joinedRes.joined, true);
  assert.deepEqual(joinedRes.nextIds, ['me', 'u-budi', 'u-nadia']);

  const leftRes = toggleVoiceLoungeParticipant(joinedRes.nextIds, 'me');
  assert.equal(leftRes.joined, false);
  assert.deepEqual(leftRes.nextIds, ['u-budi', 'u-nadia']);
});

test('toggleMessageReaction adds, toggles off, and cleans up empty reaction keys', () => {
  const step1 = toggleMessageReaction(undefined, 'like', 'me');
  assert.equal(step1.added, true);
  assert.deepEqual(step1.nextReactions, { like: ['me'] });

  const step2 = toggleMessageReaction(step1.nextReactions, 'like', 'u-budi');
  assert.equal(step2.added, true);
  assert.deepEqual(step2.nextReactions, { like: ['me', 'u-budi'] });

  const step3 = toggleMessageReaction(step2.nextReactions, 'heart', 'me');
  assert.equal(step3.added, true);
  assert.deepEqual(step3.nextReactions, {
    like: ['me', 'u-budi'],
    heart: ['me'],
  });

  const step4 = toggleMessageReaction(step3.nextReactions, 'heart', 'me');
  assert.equal(step4.added, false);
  assert.deepEqual(step4.nextReactions, {
    like: ['me', 'u-budi'],
  });
});

test('shouldSuppressNotificationToast suppresses popups in busy status or explicit DND', () => {
  assert.equal(shouldSuppressNotificationToast('online', false), false);
  assert.equal(shouldSuppressNotificationToast('away', false), false);
  assert.equal(shouldSuppressNotificationToast('busy', false), true);
  assert.equal(shouldSuppressNotificationToast('online', true), true);
});

test('countUnreadNotifications and markNotificationsReadByTarget manage unread state accurately', () => {
  const initialUnread = countUnreadNotifications(INITIAL_NOTIFICATIONS);
  assert.ok(initialUnread >= 2);

  const afterRead = markNotificationsReadByTarget(INITIAL_NOTIFICATIONS, 'room-ngopi');
  const nextUnread = countUnreadNotifications(afterRead);
  assert.equal(nextUnread, initialUnread - 1);
});

test('isConsecutiveBubbleGroup groups consecutive text messages from the same sender', () => {
  const m1 = {
    id: '1',
    targetId: 'room-lobi',
    senderId: 'u-budi',
    senderName: 'Budi_Sby',
    content: 'Pesan pertama',
    timestamp: '16:40',
    type: 'text' as const,
  };
  const m2 = {
    id: '2',
    targetId: 'room-lobi',
    senderId: 'u-budi',
    senderName: 'Budi_Sby',
    content: 'Pesan kedua beruntun',
    timestamp: '16:40',
    type: 'text' as const,
  };
  const m3 = {
    id: '3',
    targetId: 'room-lobi',
    senderId: 'u-nadia',
    senderName: 'Nadia_Bdg',
    content: 'Balasan Nadia',
    timestamp: '16:41',
    type: 'text' as const,
  };
  assert.equal(isConsecutiveBubbleGroup(undefined, m1), false);
  assert.equal(isConsecutiveBubbleGroup(m1, m2), true);
  assert.equal(isConsecutiveBubbleGroup(m2, m3), false);
});

test('applyStreamViewModeToTabs switches single tab or all tabs between Bubble and Classic IRC', () => {
  const singleChanged = applyStreamViewModeToTabs(
    INITIAL_TABS,
    'tab-room-lobi',
    'bubble',
    false
  );
  assert.equal(singleChanged.find((t) => t.id === 'tab-room-lobi')?.viewMode, 'bubble');
  assert.equal(singleChanged.find((t) => t.id === 'tab-room-ngopi')?.viewMode, 'irc');

  const allChanged = applyStreamViewModeToTabs(
    INITIAL_TABS,
    'tab-room-lobi',
    'bubble',
    true
  );
  assert.equal(allChanged.every((t) => t.viewMode === 'bubble'), true);
});



