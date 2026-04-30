// Personnages Mario Kart : fond clair pastel + emoji contrasté + contour blanc.

// Couleurs vives pour que chaque personnage reste reconnaissable.
// On garde un contour blanc pour faire ressortir le cercle sur tous les fonds.
export const AVATARS = [
  { id: 'mario',    name: 'Mario',       emoji: '🏎️', bg: '#E63946' },
  { id: 'luigi',    name: 'Luigi',       emoji: '🟢', bg: '#2A9D3F' },
  { id: 'peach',    name: 'Peach',       emoji: '👸', bg: '#F48FB1' },
  { id: 'toadette', name: 'Toadette',    emoji: '🍄', bg: '#E91E63' },
  { id: 'yoshi',    name: 'Yoshi',       emoji: '🦕', bg: '#8BC34A' },
  { id: 'bowser',   name: 'Bowser',      emoji: '🐢', bg: '#FF9800' },
  { id: 'waluigi',  name: 'Waluigi',     emoji: '☠️', bg: '#7B1FA2' },
  { id: 'rosalina', name: 'Rosalina',    emoji: '⭐', bg: '#42A5F5' },
  { id: 'donkey',   name: 'Donkey Kong', emoji: '🦍', bg: '#795548' },
  { id: 'koopa',    name: 'Koopa',       emoji: '🐚', bg: '#66BB6A' },
  { id: 'shyguy',   name: 'Shy Guy',     emoji: '🎭', bg: '#D32F2F' },
  { id: 'isabelle', name: 'Isabelle',    emoji: '🌸', bg: '#FBC02D' }
]

export function getAvatar(id) {
  return AVATARS.find(a => a.id === id) || null
}

// Couleur de fond utilisée quand l'utilisateur n'a pas choisi d'avatar
export const NO_AVATAR_BG = '#546E7A'
