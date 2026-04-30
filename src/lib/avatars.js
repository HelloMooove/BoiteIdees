// Personnages Mario Kart : fond clair pastel + emoji contrasté + contour blanc.

// Couleurs vives pour que chaque personnage reste reconnaissable.
// On garde un contour blanc pour faire ressortir le cercle sur tous les fonds.
export const AVATARS = [
  { id: 'mario', name: 'Mario', emoji: '🏎️', bg: '#d1b9bbff' },
  { id: 'luigi', name: 'Luigi', emoji: '🟢', bg: '#417414ff' },
  { id: 'peach', name: 'Peach', emoji: '👸', bg: '#F48FB1' },
  { id: 'toadette', name: 'Toadette', emoji: '🍄', bg: '#e7ceeaff' },
  { id: 'yoshi', name: 'Yoshi', emoji: '🦕', bg: '#c4f4f0ff' },
  { id: 'bowser', name: 'Bowser', emoji: '🐢', bg: '#FF9800' },
  { id: 'waluigi', name: 'Waluigi', emoji: '☠️', bg: '#7B1FA2' },
  { id: 'rosalina', name: 'Rosalina', emoji: '⭐', bg: '#42A5F5' },
  { id: 'donkey', name: 'Donkey Kong', emoji: '🦍', bg: '#be836eff' },
  { id: 'koopa', name: 'Koopa', emoji: '🐚', bg: '#66BB6A' },
  { id: 'shyguy', name: 'Shy Guy', emoji: '🎭', bg: '#D32F2F' },
  { id: 'isabelle', name: 'Isabelle', emoji: '🌸', bg: '#FBC02D' },
  { id: 'daisy', name: 'Daisy', emoji: '🌼', bg: '#2E7D32' }, // fleur jaune sur vert foncé
  { id: 'wario', name: 'Wario', emoji: '⚡', bg: '#4527A0' }, // éclair jaune sur violet foncé
  { id: 'kingboo', name: 'King Boo', emoji: '👻', bg: '#1A237E' }, // fantôme blanc sur bleu nuit
  { id: 'birdo', name: 'Birdo', emoji: '🎀', bg: '#551436ff' }, // nœud rose sur bordeaux
  { id: 'lakitu', name: 'Lakitu', emoji: '☁️', bg: '#0288D1' }, // nuage blanc sur ciel bleu
  { id: 'drybones', name: 'Dry Bones', emoji: '💀', bg: '#37474F' }  // crâne blanc sur gris foncé
]

export function getAvatar(id) {
  return AVATARS.find(a => a.id === id) || null
}

// Couleur de fond utilisée quand l'utilisateur n'a pas choisi d'avatar
export const NO_AVATAR_BG = '#546E7A'
