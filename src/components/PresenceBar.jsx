import { FONT, MONO } from "../lib/fonts.js";
/**
 * PresenceBar — who else is in this Blueprint, and where.
 *
 * One chip per person: initials (their presence color, matching the field
 * outline LivePresenceLayer draws), name, and the tab + field they're on.
 * Tap a chip to jump to them; Follow keeps you with them as they move
 * (stops when you scroll, type, or tap anything yourself).
 */

import React from 'react';
import Icon from '../Icon';
import { presenceColor, roleLabel } from '../lib/fieldPresence';
import PresenceAvatar, { whereLabel } from './PresenceAvatar';

// Why someone's mouse pointer isn't on my screen (presence `pointer`,
// Christo 2026-11-30). Nothing sent = a tab still running the version from
// before live pointers, which a reload fixes.
function pointerNote(user) {
  if (user.pointer === 'mouse') return null;
  if (user.pointer === 'touch') return 'On a touch screen, so no pointer';
  if (user.pointer === 'off') return 'Pointer turned off';
  return 'Older version open: pointer shows after a reload';
}

export default function PresenceBar({ T, onlineUsers = [], followEmail = null, pointerNotes = false, onJump, onToggleFollow }) {
  if (onlineUsers.length === 0) return null;

  return (
    <div data-presence-bar="" style={{
      display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
      padding: '8px 12px', marginBottom: 12, borderRadius: 14,
      background: T.glass || T.card, border: `1px solid ${T.glassBorder || T.separator}`,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginRight: 2 }}>
        <div style={{
          width: 6, height: 6, borderRadius: '50%', background: T.green || '#12a150',
          boxShadow: '0 0 8px rgba(18,161,80,0.5)', animation: 'bp-live-pulse 2s infinite',
        }} />
        <span style={{
          fontSize: 10, fontWeight: 600, color: T.textTertiary, textTransform: 'uppercase',
          letterSpacing: '0.15em', fontFamily: MONO,
        }}>Live</span>
      </div>

      {onlineUsers.map((user) => {
        const color = presenceColor(user.email);
        const first = (user.name || user.email || 'Someone').split(/[\s@]/)[0];
        const where = whereLabel(user);
        const following = followEmail === user.email;
        return (
          <div key={user.email} style={{
            display: 'inline-flex', alignItems: 'center', gap: 2, borderRadius: 9999,
            border: `1px solid ${following ? color : T.separator}`,
            background: following ? `${color}14` : 'transparent',
          }}>
            <button onClick={user.private ? undefined : () => onJump?.(user)} title={user.private ? `${first} is in this file` : `Jump to ${first}`} style={{
              display: 'inline-flex', alignItems: 'center', gap: 8, padding: '4px 10px 4px 4px',
              background: 'transparent', border: 'none', cursor: user.private ? 'default' : 'pointer', borderRadius: 9999,
              fontFamily: FONT, color: T.text, maxWidth: 260,
            }}>
              <PresenceAvatar user={user} size={24} />
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', minWidth: 0 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.2 }}>
                  {first}
                  <span style={{ fontWeight: 500, color: T.textTertiary }}> · {roleLabel(user)}</span>
                </span>
                {where && (
                  <span style={{
                    fontSize: 11, color: T.textSecondary, lineHeight: 1.3, maxWidth: 200,
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>{user.field_active ? 'In ' : ''}{where}</span>
                )}
                {pointerNotes && pointerNote(user) && (
                  <span style={{ fontSize: 10.5, color: T.textTertiary, lineHeight: 1.3, whiteSpace: 'nowrap' }}>{pointerNote(user)}</span>
                )}
              </span>
            </button>
            {onToggleFollow && !user.private && (
              <button onClick={() => onToggleFollow(following ? null : user.email)}
                aria-pressed={following}
                title={following ? `Stop following ${first}` : `Follow ${first}`}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 4, marginRight: 4,
                  padding: '4px 10px', borderRadius: 9999, cursor: 'pointer', fontFamily: FONT,
                  fontSize: 11.5, fontWeight: 600,
                  border: 'none', background: following ? color : `${T.blue}12`,
                  color: following ? '#fff' : T.blue,
                }}>
                <Icon name={following ? 'x' : 'eye'} size={12} />{following ? 'Following' : 'Follow'}
              </button>
            )}
          </div>
        );
      })}

      <style>{`@keyframes bp-live-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }`}</style>
    </div>
  );
}
