export type UserRole = 'brigadier' | 'manager' | 'director' | 'storekeeper'
export type ReportType = 'done' | 'purchase' | 'issue'
export type ObjectStatus = 'active' | 'completed' | 'archive'
export type ItemStatus = 'new' | 'accepted' | 'in_transit' | 'purchased'
export type SubscriptionPlan = 'starter' | 'pro' | 'business'

export interface Organization {
  id: string
  name: string
  subscription_plan: SubscriptionPlan | null
  subscription_status: 'trial' | 'active' | 'cancelled' | 'expired'
  trial_ends_at: string | null
  stripe_customer_id: string | null
  created_at: string
}

export interface SiteObject {
  id: string
  organization_id: string
  name: string
  address: string | null
  status: ObjectStatus
  invite_code: string
  created_at: string
}

export interface Profile {
  id: string
  user_id: string
  organization_id: string
  role: UserRole
  name: string
  fcm_token: string | null
}

export interface ObjectAssignment {
  id: string
  object_id: string
  user_id: string
  assigned_at: string
}

export interface Report {
  id: string
  object_id: string
  author_id: string
  type: ReportType
  audio_url: string | null
  transcript: string | null
  created_at: string
  object?: SiteObject
  author?: Profile
  items?: ReportItem[]
}

export interface ReportItem {
  id: string
  report_id: string
  text: string
  quantity: number | null
  unit: string | null
  status: ItemStatus
  photo_url: string | null
}
