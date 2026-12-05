export interface UserProfile {
  id: string;
  email: string;
  email_verified_at?: string | null;
  username: string;
  display_name: string;
  avatar_url: string | null;
  cover_url: string | null;
  bio: string | null;
  website: string | null;
  location: string | null;
  is_verified: number | boolean;
  accent_color: string;
  name_color?: string | null;
  name_gradient?: string | null;
  name_font?: string | null;
  name_effect?: string | null;
  admin_role?: string | null;
  subscription_tier?: 'free' | 'plus' | 'creator' | string;
  layout_preset: 'classic' | 'showcase' | 'minimal' | 'creator';
  followers_count: number;
  following_count: number;
  friends_count: number;
  posts_count: number;
  total_xp: number;
  level: number;
  locale?: 'en' | 'id';
  theme?: 'system' | 'dark' | 'light' | 'cyber' | 'cartoon' | 'cartoon_dark' | 'winter' | 'neko' | 'kuromi' | 'cinnamoroll' | 'pikachu' | 'hatsune';
  profile_visibility?: 'public' | 'friends' | 'private';
  show_shimeji?: number | boolean;
  shimeji_count?: number;
  show_emoji_effects?: number | boolean;
  show_name_effects?: number | boolean;
}

export interface PostMedia {
  id: string;
  media_type: 'image' | 'video';
  file_url: string;
}

export interface PollOption {
  id: string;
  label: string;
  votes_count: number;
}

export interface PostPoll {
  id: string;
  question: string;
  total_votes: number;
  user_vote_option_id: string | null;
  options: PollOption[];
}

export interface PostItem {
  id: string;
  author_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_verified: number | boolean;
  name_color?: string | null;
  name_gradient?: string | null;
  name_font?: string | null;
  name_effect?: string | null;
  is_spotlight?: number | boolean;
  is_pinned?: number | boolean;
  is_muted_notif?: number | boolean;
  content: string;
  visibility: 'public' | 'friends' | 'private';
  community_name?: string | null;
  community_slug?: string | null;
  reactions_count: number;
  comments_count: number;
  reposts_count: number;
  user_reaction: 'like' | 'love' | 'laugh' | 'wow' | 'support' | 'sad' | null;
  is_bookmarked: number | boolean;
  media: PostMedia[];
  poll?: PostPoll | null;
  created_at: string;
  updated_at?: string;
}

export interface StoryItem {
  id: string;
  author_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  story_type: 'text' | 'image' | 'video';
  caption: string | null;
  media_url: string | null;
  bg_gradient: string;
  has_viewed: number | boolean;
  created_at: string;
}

export interface CommentItem {
  id: string;
  post_id: string;
  author_id: string;
  parent_id: string | null;
  username: string;
  display_name: string;
  avatar_url: string | null;
  is_verified?: number | boolean;
  name_color?: string | null;
  name_gradient?: string | null;
  name_font?: string | null;
  name_effect?: string | null;
  content: string;
  media_url?: string | null;
  created_at: string;
}

export interface CommunityItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  category: string;
  privacy: 'public' | 'private';
  members_count: number;
  my_role?: string | null;
  my_status?: 'active' | 'pending' | null;
}

export interface ConversationItem {
  id: string;
  type: 'direct' | 'group';
  display_title: string;
  last_body: string | null;
  unread_count: number;
  peer?: {
    user_id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
  } | null;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  reply_to_id?: string | null;
  reply_preview?: {
    id: string;
    display_name: string;
    body: string;
    attachment_type: string;
  } | null;
  display_name: string;
  username: string;
  body: string;
  attachment_url: string | null;
  attachment_name?: string | null;
  attachment_type: string;
  is_edited?: boolean;
  is_deleted?: boolean;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  category: string;
  message: string;
  link_url: string | null;
  is_read: number | boolean;
  actor_name: string | null;
  created_at: string;
}

export interface MoodItem {
  id: string;
  username: string;
  display_name: string;
  mood_label: string;
  accent_hex: string;
  note: string | null;
  created_at: string;
}

export interface MemoryItem {
  id: string;
  title: string;
  note: string | null;
  media_url: string | null;
  memory_date: string;
}
