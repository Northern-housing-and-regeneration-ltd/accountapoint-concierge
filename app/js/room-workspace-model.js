// "Connect your workspace" card: wording, checks and the exact request bodies. No DOM, no network (js/room-workspace.js draws it). Same checks as api/src/lib/workspace.js; the database repeats them.
(function (root) {
'use strict';
var GOOGLE_CLIENT_ID = '110752891218138091591';   // our service account's client id: public by design, it is what the admin pastes into the Admin console
var MS_APP_ID = null;                              // the multi-tenant Entra app registration: not created yet, so the Microsoft steps say so instead of showing a made-up id
var GP = 'https://www.googleapis.com/auth/';
var GOOGLE_SCOPES = ['drive', 'gmail.modify', 'gmail.send', 'gmail.settings.basic', 'calendar', 'spreadsheets', 'documents', 'presentations', 'forms', 'tasks', 'contacts', 'chat.messages', 'chat.spaces', 'script.projects',
  'admin.directory.user', 'admin.directory.group', 'admin.directory.group.member', 'admin.directory.orgunit', 'admin.directory.domain.readonly', 'admin.reports.audit.readonly', 'apps.groups.settings', 'apps.licensing'].map(function (s) { return GP + s; });
var MS_ROLES = ['Mail.ReadWrite', 'Mail.Send', 'Files.ReadWrite.All', 'Sites.FullControl.All', 'Calendars.ReadWrite', 'Contacts.ReadWrite', 'Tasks.ReadWrite.All', 'User.ReadWrite.All', 'Group.ReadWrite.All', 'Directory.ReadWrite.All',
  'Chat.ReadWrite.All', 'OnlineMeetings.ReadWrite.All', 'OnlineMeetingTranscript.Read.All', 'AuditLog.Read.All', 'Reports.Read.All'];
var CLASSES = [['read', 'Read mail, files and calendar'], ['directory_read', 'Read your people and groups'], ['draft', 'Write drafts (never sent)'], ['files_write', 'Create and change files'], ['calendar_write', 'Create and change calendar events'],
  ['directory_write', 'Change people and groups'], ['send', 'Send mail'], ['security_settings', 'Change security settings'], ['account_admin', 'Suspend accounts or reset passwords']];
var MODES = [['off', 'Off'], ['shadow', 'Shadow: log only, change nothing'], ['assisted', 'Assisted: a person approves each action'], ['autonomous', 'Autonomous: acts on its own, logged']];
var ALWAYS_OFF = ['security_settings', 'account_admin'];
var TEXT = {
  access: 'We use one assistant identity on your domain (for example maya@yourdomain), never a person’s mailbox. We can read and prepare work, and every action we take is logged here.',
  never: 'We will never change a security setting, suspend an account or reset a password. Mail is never sent without a person approving it. You can stop everything with one switch.',
  terms: 'I accept the data processing terms (UK GDPR Article 28) on behalf of my business and I am allowed to set this up.',
  noTenant: 'Microsoft 365 setup is being prepared. We will send you the consent link as soon as it is ready.', // [proof: asserted in api/tests/ap-workspace-room.test.js]
  network: 'Could not reach the service. Please try again.', saved: 'Saved.',
  owner: 'Only the practice owner can change these settings.'
};
var DOMAIN_RE = /^(?=.{3,253}$)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/, UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// -> {body} | {error, field}. The terms version is never sent: the server adds it.
function checkConsent(f) {
  f = f || {};
  if (f.provider !== 'google' && f.provider !== 'microsoft') return { error: 'Choose Google or Microsoft.', field: 'provider' };
  var d = String(f.domain || '').trim().toLowerCase();
  if (!DOMAIN_RE.test(d)) return { error: 'Enter the domain your email uses, for example yourcompany.co.uk.', field: 'domain' };
  var c = { provider: f.provider, domain: d, accept_dpa: f.accept_dpa === true };
  if (f.provider === 'microsoft' && String(f.tenant_ref || '').trim()) { var t = String(f.tenant_ref).trim(); if (!UUID_RE.test(t)) return { error: 'The Microsoft tenant ID looks like 8-4-4-4-12 letters and digits.', field: 'tenant_ref' }; c.tenant_ref = t.toLowerCase(); }
  if (!c.accept_dpa) return { error: 'Accept the data processing terms to continue.', field: 'accept_dpa' };
  return { body: { consent: c } };
}
var STATUS = { pending: 'Waiting for your administrator and our check', verified: 'Connected and checked', failed: 'The check failed: ask your administrator to review the settings', revoked: 'Disconnected' };
function statusText(s) { return STATUS[s] || STATUS.failed; }
// What the administrator must do, in order. Honest about what is not ready.
function adminSteps(c) {
  if (!c) return [];
  if (c.provider === 'google') return ['Sign in to the Google Admin console as a super administrator.', 'Open Security, then Access and data control, then API controls, then Domain-wide delegation.', 'Add new: Client ID ' + GOOGLE_CLIENT_ID + ', and paste the scopes below.', 'Create the assistant user (for example maya@' + c.domain + ') and share the folders you want us to work in with it.', 'Tell us you are done: we run a check that only requests access and reads nothing.'];
  return MS_APP_ID ? ['Open the consent link we sent you as a Microsoft 365 global administrator.', 'Approve the permissions.', 'Create the assistant user (for example maya@' + c.domain + ').', 'Tell us you are done: we run a check that only requests access and reads nothing.'] : [TEXT.noTenant];
}
function policyBody(id, cls, mode) { return { policy: { connection_id: id, action_class: cls, mode: mode } }; }
function modesFor(cls) { return ALWAYS_OFF.indexOf(cls) >= 0 ? [MODES[0]] : cls === 'send' ? MODES.slice(0, 3) : MODES; }
function killBody(id, on) { return { kill: { connection_id: id, on: on === true } }; }
function revokeBody(id) { return { revoke: { connection_id: id } }; }
function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var M = { GOOGLE_CLIENT_ID: GOOGLE_CLIENT_ID, MS_APP_ID: MS_APP_ID, GOOGLE_SCOPES: GOOGLE_SCOPES, MS_ROLES: MS_ROLES, CLASSES: CLASSES, MODES: MODES, ALWAYS_OFF: ALWAYS_OFF, TEXT: TEXT, checkConsent: checkConsent, statusText: statusText, adminSteps: adminSteps,
  policyBody: policyBody, modesFor: modesFor, killBody: killBody, revokeBody: revokeBody, esc: esc };
if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.RoomWorkspaceModel = M;
})(typeof window !== 'undefined' ? window : this);
