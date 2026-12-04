export type Locale = 'en' | 'id';

const DICT: Record<Locale, Record<string, string>> = {
  en: {
    tagline: 'Your world. Your connections.',
    home: 'Home',
    explore: 'Explore',
    communities: 'Communities',
    messages: 'Messages',
    profile: 'Profile',
    forYou: 'For You',
    following: 'Following',
    friends: 'Friends',
    signIn: 'Sign In',
    createAccount: 'Create Account',
    signOut: 'Sign Out',
    publish: 'Publish',
    composePlaceholder: 'Share something with your universe... Use #hashtags or @mentions',
    emptyFeed: 'Your feed is quiet right now. Follow creators or publish your first signal.',
    identityStudio: 'Identity Studio',
    moodspace: 'MoodSpace',
    memoryLane: 'Memory Lane',
    creatorSpace: 'Creator Space',
    notifications: 'Notifications',
    save: 'Save Changes',
  },
  id: {
    tagline: 'Duniamu. Koneksimu.',
    home: 'Beranda',
    explore: 'Jelajahi',
    communities: 'Komunitas',
    messages: 'Pesan',
    profile: 'Profil',
    forYou: 'Untuk Anda',
    following: 'Mengikuti',
    friends: 'Teman',
    signIn: 'Masuk',
    createAccount: 'Buat Akun',
    signOut: 'Keluar',
    publish: 'Terbitkan',
    composePlaceholder: 'Bagikan sesuatu ke semesta Anda... Gunakan #tagar atau @mention',
    emptyFeed: 'Beranda Anda masih sepi. Ikuti kreator atau buat postingan pertama Anda.',
    identityStudio: 'Identity Studio',
    moodspace: 'MoodSpace',
    memoryLane: 'Memory Lane',
    creatorSpace: 'Creator Space',
    notifications: 'Notifikasi',
    save: 'Simpan Perubahan',
  },
};

export function t(locale: Locale, key: string): string {
  return DICT[locale]?.[key] ?? DICT.en[key] ?? key;
}
