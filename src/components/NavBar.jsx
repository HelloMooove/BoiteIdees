import { Link, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Shield, PlusCircle, Vote as VoteIcon, Trophy } from 'lucide-react'
import { AvatarBubble } from './AvatarPicker.jsx'
import { getInitials } from '../lib/user.js'

export default function NavBar({ user, onLogout, onRequireAuth }) {
  const location = useLocation()
  const navigate = useNavigate()
  const isActive = (path) => location.pathname === path

  return (
    <header className="sticky top-0 z-30 backdrop-blur-md bg-mk-dark/70 border-b-4 border-mk-gold/80 shadow-lg">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2 group">
          <div className="w-9 h-9 rounded-full bg-mk-gold flex items-center justify-center border-2 border-white/80 shadow group-hover:rotate-12 transition-transform">
            <Trophy className="w-5 h-5 text-mk-dark" />
          </div>
          <div className="leading-tight">
            <div className="font-arcade text-lg uppercase tracking-wider text-mk-gold drop-shadow">
              Boîte à idées IA
            </div>
            <div className="text-[10px] text-orange-100/70 -mt-1 hidden sm:block">
              Le grand prix des bonnes idées 🏁
            </div>
          </div>
        </Link>

        <nav className="flex items-center gap-2">
          <NavButton
            label="Soumettre"
            icon={<PlusCircle className="w-4 h-4" />}
            active={isActive('/submit')}
            onClick={() => user ? navigate('/submit') : onRequireAuth('/submit')}
          />
          <NavButton
            label="Voter"
            icon={<VoteIcon className="w-4 h-4" />}
            active={isActive('/vote')}
            onClick={() => user ? navigate('/vote') : onRequireAuth('/vote')}
            primary
          />
          {user?.is_admin && (
            <Link
              to="/admin"
              aria-label="Admin"
              title="Admin"
              className={`flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-bold uppercase tracking-wider transition border-b-2 ${
                isActive('/admin')
                  ? 'bg-mk-gold text-mk-dark border-mk-dark/40'
                  : 'bg-white/10 text-mk-gold border-transparent hover:bg-white/20'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          )}

          {user ? (
            <div className="flex items-center gap-2 ml-2 pl-3 border-l border-white/20">
              <AvatarBubble
                avatarId={user.avatar}
                initials={getInitials(user.first_name, user.last_name)}
                size="sm"
              />
              <span className="hidden sm:inline text-sm text-orange-100">{user.first_name}</span>
              <button
                onClick={onLogout}
                title="Se déconnecter"
                className="p-1.5 rounded-full text-orange-100 hover:bg-white/10"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : null}
        </nav>
      </div>
    </header>
  )
}

function NavButton({ label, icon, onClick, active, primary }) {
  const base = 'flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-bold uppercase tracking-wider transition border-b-2'
  const styles = primary
    ? `bg-mk-gold text-mk-dark border-yellow-700 hover:brightness-110 ${active ? 'ring-2 ring-white/60' : ''}`
    : `bg-white/10 text-mk-gold border-transparent hover:bg-white/20 ${active ? 'bg-white/20' : ''}`
  return (
    <button onClick={onClick} className={`${base} ${styles}`}>
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
}
