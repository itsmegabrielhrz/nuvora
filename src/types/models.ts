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
  instagram_handle?: string | null;
  location: string | null;
  date_of_birth?: string | null;
  birthday_visibility?: 'public' | 'friends' | 'private';
  interests_json?: string | null;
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
  show_read_receipts?: number | boolean;
  show_last_seen?: number | boolean;
  allow_message_requests?: number | boolean;
  allow_followers?: number | boolean;
  created_at?: string;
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
  user_reaction: 'like' | 'love' | 'laugh' | 'wow' | 'support' | 'sad' | 'angry' | 'pacman' | null;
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
  reactions_count?: number;
  user_reaction?: string | null;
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
  official_title?: string;
  local_nickname?: string | null;
  last_body: string | null;
  last_message_at?: string | null;
  unread_count: number;
  is_pinned?: number | boolean;
  is_archived?: number | boolean;
  is_muted?: number | boolean;
  request_status?: 'accepted' | 'pending' | 'declined';
  members_count?: number;
  avatar_url?: string | null;
  peer?: {
    user_id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
    is_verified?: number | boolean;
    is_online?: boolean;
    name_color?: string | null;
    name_gradient?: string | null;
    name_font?: string | null;
    name_effect?: string | null;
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
  sender_nickname?: string | null;
  username: string;
  name_color?: string | null;
  name_gradient?: string | null;
  name_font?: string | null;
  name_effect?: string | null;
  body: string;
  attachment_url: string | null;
  attachment_name?: string | null;
  attachment_type: string;
  sticker_id?: string | null;
  is_pinned?: boolean;
  is_forwarded?: boolean;
  is_read?: boolean;
  reactions?: Array<{ emoji: string; count: number; mine: boolean }>;
  is_edited?: boolean;
  is_deleted?: boolean;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  category: string;
  group_category?: 'interactions' | 'friends' | 'communities' | 'system' | string;
  entity_type?: string | null;
  entity_id?: string | null;
  message: string;
  context_excerpt?: string | null;
  link_url: string | null;
  is_read: number | boolean;
  actor_name: string | null;
  actor_username?: string | null;
  actor_avatar?: string | null;
  time_ago?: string | null;
  created_at: string;
}

export interface DailyTrendItem {
  id: string;
  tag: string;
  posts_today: number;
  posts_yesterday: number;
  delta: number;
  interactions_today: number;
  participants_today: number;
  trend_direction: 'new' | 'up' | 'down' | 'steady';
  trend_label: string;
  last_activity_at: string | null;
  last_activity_ago: string | null;
  url: string;
}

export interface DailyTrendResponse {
  ok: boolean;
  date: string;
  timezone: string;
  period_label: string;
  updated_at: string;
  total: number;
  items: DailyTrendItem[];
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

export interface StoryHighlightSlide {
  id: string;
  highlight_id: string;
  story_id?: string | null;
  media_url: string | null;
  media_type: 'image' | 'video' | 'text';
  caption?: string | null;
  bg_gradient?: string | null;
  sort_order?: number;
  created_at?: string;
}

export interface StoryHighlight {
  id: string;
  title: string;
  description?: string | null;
  cover_url: string | null;
  media_url?: string | null;
  items_count?: number;
  items?: StoryHighlightSlide[];
  created_at?: string;
}

export interface BrandPageItem {
  id: string;
  owner_id: string;
  slug: string;
  name: string;
  category: string;
  bio: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  website: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  address?: string | null;
  operating_hours?: string | null;
  social_links_json?: string | null;
  template_key?: string | null;
  visibility?: 'public' | 'unpublished' | 'unlisted';
  messaging_enabled?: number | boolean;
  reviews_enabled?: number | boolean;
  welcome_message?: string | null;
  verification_tier?: string | null;
  cta_label: string | null;
  cta_url: string | null;
  is_verified: number | boolean;
  is_featured?: number | boolean;
  followers_count: number;
  likes_count: number;
  posts_count: number;
  views_count?: number;
  is_following: number | boolean;
  is_liked?: number | boolean;
  can_manage?: boolean;
  my_role?: string | null;
  avg_rating?: number | string;
  reviews_count?: number;
  created_at?: string;
}

export interface BrandPageAdmin {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: string;
}

export interface BrandPageReview {
  id: string;
  page_id: string;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  rating: number;
  recommend?: number | boolean;
  review_text: string | null;
  reply_text?: string | null;
  replied_at?: string | null;
  created_at: string;
}

export interface BrandPageEvent {
  id: string;
  page_id: string;
  title: string;
  description?: string | null;
  location?: string | null;
  event_url?: string | null;
  cover_url?: string | null;
  starts_at: string;
  ends_at?: string | null;
  going_count: number;
  interested_count: number;
  my_rsvp?: 'going' | 'interested' | null;
}

export interface BrandPageCatalogItem {
  id: string;
  page_id: string;
  item_type: 'product' | 'service';
  title: string;
  description?: string | null;
  price_idr: number;
  price_label?: string | null;
  image_url?: string | null;
  cta_url?: string | null;
}

export interface PaymentCheckout {
  id: string;
  ref_id: string;
  transaction_id?: string | null;
  amount_idr: number;
  order_amount_idr?: number;
  unique_offset?: number;
  gateway?: 'roxyr' | 'xoftware' | string;
  gateway_label?: string;
  package_name: string;
  target_type: 'subscription' | 'creator_plan' | 'wallet_topup';
  qris_text?: string | null;
  qr_image_url?: string | null;
  payment_url?: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  expires_at?: string;
}

export interface CreatorPlan {
  id: string;
  creator_id: string;
  title: string;
  description?: string | null;
  price_idr: number;
  duration_days: number;
  perks?: string[];
  is_active: number | boolean;
  active_subscribers?: number;
}

export interface WalletSummary {
  user_id: string;
  balance_idr: number;
  total_earned_idr: number;
}

export interface CallSession {
  id: string;
  conversation_id: string;
  caller_id: string;
  callee_id: string;
  call_type: 'audio' | 'video';
  status: 'ringing' | 'active' | 'ended' | 'missed' | 'declined' | 'busy';
  role?: 'caller' | 'callee';
  caller_username?: string;
  caller_name?: string;
  caller_avatar?: string | null;
  callee_username?: string;
  callee_name?: string;
  callee_avatar?: string | null;
  duration_sec?: number;
  started_at?: string;
  answered_at?: string | null;
}
