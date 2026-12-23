import { formatValue as readValue } from '../lib/changeLog.js';
import { FONT } from "../lib/fonts.js";
/**
 * VersionTimeline — Visual history of all changes to a Blueprint scenario.
 *
 * Shows a timeline of edits by both LO and borrower, with:
 *   - Who made the change
 *   - What fields changed (with old → new values)
 *   - Bookmarked versions
 *   - Undo button for most recent change
 *   - Revert to any previous version
 */

import { DARK } from "../lib/theme.js";
import React, { useState, useMemo } from 'react';


const USER_COLORS = { lo: '#3B6BF5', borrower: '#12a150' };

const FIELD_LABELS = {
  salesPrice: 'Purchase Price', purchasePrice: 'Purchase Price',
  downPayment: 'Down Payment', downPct: 'Down %',
  interestRate: 'Rate', rate: 'Rate',
  loanTerm: 'Term', term: 'Term',
  creditScore: 'Credit Score', ficoScore: 'Credit Score',
  loanType: 'Loan Type', annualIncome: 'Income',
  hoa: 'HOA', annualIns: 'Insurance',
  city: 'City', propertyState: 'State',
};

// One rule for how a saved value reads (dollars, percents, years), shared with the Changes tab.
const formatValue = (field, val) => (val == null || val === '' ? '—' : readValue(field, val));

function timeAgo(dateStr) {
  const d = new Date(dateStr);
  const now = new Date();
  const diffMs = now - d;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function VersionTimeline({
  T = DARK,
  history = [],
  bookmarks = [],
  onUndo = null,
  onRevertTo = null,
  onCreateBookmark = null,
  userType = 'lo',
  getChangeSummary = null,
  maxVisible = 20,
}) {
  const [expanded, setExpanded] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [bookmarkLabel, setBookmarkLabel] = useState('');
  const [showBookmarkInput, setShowBookmarkInput] = useState(false);

  const visibleHistory = showAll ? history : history.slice(0, maxVisible);

  // Group changes by date
  const grouped = useMemo(() => {
    const groups = {};
    for (const change of visibleHistory) {
      const date = new Date(change.created_at).toLocaleDateString('en-US', {
        weekday: 'short', month: 'short', day: 'numeric',
      });
      if (!groups[date]) groups[date] = [];
      groups[date].push(change);
    }
    return groups;
  }, [visibleHistory]);

  if (history.length === 0) {
    return (
      <div style={{
        background: T.card,
        border: `1px solid ${T.cardBorder}`,
        boxShadow: T.cardShadow,
        borderRadius: 12,
        padding: 20,
        textAlign: 'center',
      }}>
        <div style={{ fontSize: 13, color: T.textTertiary, fontFamily: FONT }}>
          No changes recorded yet
        </div>
      </div>
    );
  }

  return (
    <div style={{
      background: T.card,
      border: `1px solid ${T.cardBorder}`,
      boxShadow: T.cardShadow,
      borderRadius: 12,
      padding: 16,
    }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 14,
      }}>
        <div style={{
          fontSize: 11,
          fontWeight: 600,
          color: T.textSecondary,
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          fontFamily: FONT,
        }}>VERSION HISTORY</div>

        <div style={{ display: 'flex', gap: 6 }}>
          {/* Undo button */}
          {history.length > 0 && onUndo && userType === 'lo' && (
            <button
              onClick={onUndo}
              style={{
                padding: '4px 10px',
                background: `${T.text}0A`,
                border: `1px solid ${T.separator}`,
                borderRadius: 6,
                color: T.textSecondary,
                fontSize: 11,
                cursor: 'pointer',
                fontFamily: FONT,
              }}
            >
              <span style={{ marginRight: 4 }}>&#8617;</span> Undo
            </button>
          )}

          {/* Bookmark button */}
          {userType === 'lo' && onCreateBookmark && (
            <button
              onClick={() => setShowBookmarkInput(!showBookmarkInput)}
              style={{
                padding: '4px 10px',
                background: 'rgba(59,107,245, 0.08)',
                border: '1px solid rgba(59,107,245, 0.2)',
                borderRadius: 6,
                color: '#3B6BF5',
                fontSize: 11,
                cursor: 'pointer',
                fontFamily: FONT,
              }}
            >
              <span style={{ marginRight: 4 }}>&#9733;</span> Bookmark
            </button>
          )}
        </div>
      </div>

      {/* Bookmark input */}
      {showBookmarkInput && (
        <div style={{
          display: 'flex', gap: 6, marginBottom: 12,
          padding: 10, background: 'rgba(59,107,245, 0.04)',
          borderRadius: 8, border: '1px solid rgba(59,107,245, 0.1)',
        }}>
          <input
            value={bookmarkLabel}
            onChange={e => setBookmarkLabel(e.target.value)}
            placeholder="Version name (e.g. Pre-Approval Locked)"
            style={{
              flex: 1, padding: '6px 10px',
              background: T.inputBg, border: `1px solid ${T.separator}`,
              borderRadius: 6, color: T.text, fontSize: 12,
              fontFamily: FONT, outline: 'none',
            }}
          />
          <button
            onClick={() => {
              if (bookmarkLabel.trim()) {
                onCreateBookmark(bookmarkLabel.trim());
                setBookmarkLabel('');
                setShowBookmarkInput(false);
              }
            }}
            style={{
              padding: '6px 12px',
              background: '#3B6BF5', border: 'none',
              borderRadius: 6, color: '#fff', fontSize: 12,
              fontWeight: 600, cursor: 'pointer', fontFamily: FONT,
            }}
          >Save</button>
        </div>
      )}

      {/* Timeline */}
      {Object.entries(grouped).map(([date, changes]) => (
        <div key={date} style={{ marginBottom: 12 }}>
          <div style={{
            fontSize: 10, color: T.textTertiary, fontWeight: 600,
            textTransform: 'uppercase', letterSpacing: '0.06em',
            marginBottom: 6, fontFamily: FONT,
          }}>{date}</div>

          {changes.map((change, i) => {
            const color = USER_COLORS[change.changed_by] || T.textTertiary;
            const isExpanded = expanded === change.id;
            const diffs = change.field_diffs || {};
            const diffCount = Object.keys(diffs).length;
            const isBookmark = change.is_bookmark;

            return (
              <div
                key={change.id || i}
                onClick={() => setExpanded(isExpanded ? null : change.id)}
                style={{
                  display: 'flex',
                  gap: 10,
                  padding: '8px 10px',
                  borderRadius: 6,
                  cursor: 'pointer',
                  background: isExpanded ? `${T.text}08` : 'transparent',
                  transition: 'background 0.15s',
                  borderLeft: isBookmark ? '3px solid #3B6BF5' : '3px solid transparent',
                  marginLeft: -3,
                }}
              >
                {/* Timeline dot */}
                <div style={{
                  width: 8, height: 8,
                  borderRadius: '50%',
                  background: isBookmark ? '#3B6BF5' : color,
                  marginTop: 4,
                  flexShrink: 0,
                }} />

                <div style={{ flex: 1, minWidth: 0 }}>
                  {/* Summary line */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ fontSize: 12, color: T.text, fontFamily: FONT }}>
                      {isBookmark && change.version_label ? (
                        <span style={{ color: '#3B6BF5', fontWeight: 600 }}>
                          {change.version_label}
                        </span>
                      ) : (
                        <>
                          <span style={{ color, fontWeight: 600 }}>
                            {change.changed_by_name?.split(' ')[0] || (change.changed_by === 'lo' ? 'LO' : 'Borrower')}
                          </span>
                          {' '}
                          <span style={{ color: T.textSecondary }}>
                            {getChangeSummary ? getChangeSummary(change) : `${diffCount} field${diffCount !== 1 ? 's' : ''}`}
                          </span>
                        </>
                      )}
                    </div>
                    <span style={{
                      fontSize: 10, color: T.textTertiary, fontFamily: FONT,
                      flexShrink: 0, marginLeft: 8,
                    }}>
                      {timeAgo(change.created_at)}
                    </span>
                  </div>

                  {/* Expanded: field diffs */}
                  {isExpanded && diffCount > 0 && (
                    <div style={{ marginTop: 8 }}>
                      {Object.entries(diffs).slice(0, 10).map(([field, diff]) => (
                        <div key={field} style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '4px 0',
                          borderBottom: `1px solid ${T.separator}`,
                          fontSize: 11,
                        }}>
                          <span style={{ color: T.textTertiary, minWidth: 80, fontFamily: FONT }}>
                            {FIELD_LABELS[field] || field}
                          </span>
                          <span style={{ color: '#e5484d', fontFamily: FONT, textDecoration: 'line-through', opacity: 0.6 }}>
                            {formatValue(field, diff.old)}
                          </span>
                          <span style={{ color: T.textTertiary }}>&#8594;</span>
                          <span style={{ color: '#12a150', fontFamily: FONT, fontWeight: 600 }}>
                            {formatValue(field, diff.new)}
                          </span>
                        </div>
                      ))}

                      {/* Revert button */}
                      {userType === 'lo' && onRevertTo && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onRevertTo(change.id);
                          }}
                          style={{
                            marginTop: 8, padding: '4px 10px',
                            background: 'rgba(217,138,11, 0.08)',
                            border: '1px solid rgba(217,138,11, 0.2)',
                            borderRadius: 5, color: '#d98a0b',
                            fontSize: 10, fontWeight: 600,
                            cursor: 'pointer', fontFamily: FONT,
                          }}
                        >Revert to this version</button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ))}

      {/* Show more */}
      {!showAll && history.length > maxVisible && (
        <button
          onClick={() => setShowAll(true)}
          style={{
            width: '100%', padding: 8,
            background: 'none', border: 'none',
            color: '#3B6BF5', fontSize: 12,
            cursor: 'pointer', fontFamily: FONT,
          }}
        >Show all {history.length} changes</button>
      )}
    </div>
  );
}
