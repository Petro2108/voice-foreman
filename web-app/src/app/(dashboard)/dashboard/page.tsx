import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import DashboardClient from './DashboardClient'

export default async function DashboardPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('*, organizations(*)')
    .eq('user_id', user.id)
    .single()

  if (!profile) redirect('/onboarding')

  const { data: objects } = await supabase
    .from('objects')
    .select(`
      *,
      reports(
        id, type, created_at,
        report_items(id, status)
      )
    `)
    .eq('organization_id', profile.organization_id)
    .neq('status', 'archive')
    .order('created_at', { ascending: false })

  return (
    <DashboardClient
      profile={profile}
      initialObjects={objects ?? []}
    />
  )
}
