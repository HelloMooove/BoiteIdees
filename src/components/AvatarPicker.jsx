import { AVATARS, getAvatar, NO_AVATAR_BG } from '../lib/avatars.js'
import { Check } from 'lucide-react'

export default function AvatarPicker({ value, onChange, size = 'md' }) {
  const dim = size === 'sm' ? 'w-11 h-11' : 'w-14 h-14'
  return (
    <div className="grid grid-cols-6 gap-2">
      {AVATARS.map(a => {
        const selected = value === a.id
        return (
          <button
            key={a.id}
            type="button"
            onClick={() => onChange(selected ? null : a.id)}
            title={a.name}
            className={[
              'relative rounded-full flex items-center justify-center',
              'transition-transform duration-150 hover:scale-110',
              'shadow-md',
              dim,
              selected ? 'ring-2 ring-mk-gold ring-offset-2 ring-offset-mk-sand' : ''
            ].join(' ')}
            style={{ background: a.bg, border: '2px solid white' }}
          >
            <span aria-hidden style={{ fontSize: '1.5rem', lineHeight: 1 }}>{a.emoji}</span>
            {selected && (
              <span className="absolute -top-1 -right-1 bg-mk-gold rounded-full p-0.5 border border-white">
                <Check className="w-3 h-3 text-mk-dark" />
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function AvatarBubble({ avatarId, initials, size = 'md' }) {
  const dim = {
    xs: { box: 'w-6 h-6', font: '0.85rem', initials: 'text-[10px]' },
    sm: { box: 'w-8 h-8', font: '1rem',    initials: 'text-xs' },
    md: { box: 'w-10 h-10', font: '1.25rem', initials: 'text-sm' },
    lg: { box: 'w-12 h-12', font: '1.5rem',  initials: 'text-base' }
  }[size] || { box: 'w-10 h-10', font: '1.25rem', initials: 'text-sm' }

  const avatar = getAvatar(avatarId)
  if (avatar) {
    return (
      <div
        className={`${dim.box} rounded-full flex items-center justify-center shadow-md shrink-0`}
        style={{ background: avatar.bg, border: '2px solid white' }}
        title={avatar.name}
      >
        <span aria-hidden style={{ fontSize: dim.font, lineHeight: 1 }}>{avatar.emoji}</span>
      </div>
    )
  }
  return (
    <div
      className={`${dim.box} rounded-full flex items-center justify-center shadow-md shrink-0 font-bold text-white ${dim.initials}`}
      style={{ background: NO_AVATAR_BG, border: '2px solid white' }}
    >
      {initials || '?'}
    </div>
  )
}
