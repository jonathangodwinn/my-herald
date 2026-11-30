'use strict';

function cleanPresenceText(value, fallback = '') {
  const clean = String(value ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  return clean || fallback;
}

function fitDiscordField(value, limit = 128) {
  return Array.from(cleanPresenceText(value)).slice(0, limit).join('');
}

function createWritingActivity(payload = {}, startedAt = Date.now(), assetKey = 'herald') {
  const title = cleanPresenceText(payload.title, 'Untitled writing');
  const writingType = cleanPresenceText(payload.docType, 'Manuscript');
  const project = cleanPresenceText(payload.project, 'Independent Writing');
  const words = Math.max(0, Math.floor(Number(payload.wordCount) || 0));
  const pages = Math.max(1, Math.floor(Number(payload.pages) || 1));
  const activity = {
    details: fitDiscordField('Writing ' + writingType + ': ' + title, 128),
    state: fitDiscordField(project + ' · ' + words.toLocaleString('en-US') + ' words · ' + pages + (pages === 1 ? ' page' : ' pages'), 128),
    timestamps: { start: Number.isFinite(Number(startedAt)) ? Number(startedAt) : Date.now() },
    instance: false
  };
  const key = cleanPresenceText(assetKey).toLowerCase();
  if (key) {
    activity.assets = {
      large_image: key,
      large_text: fitDiscordField('My Herald · ' + project, 128)
    };
  }
  return activity;
}

module.exports = { createWritingActivity, fitDiscordField, cleanPresenceText };
