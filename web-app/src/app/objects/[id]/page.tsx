import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import ObjectClient from './ObjectClient'

export default async function ObjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: profile }, { data: object }] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', user.id).single(),
    supabase.from('objects').select('*').eq('id', id).single(),
  ])

  if (!profile || !object) redirect('/dashboard')

  const { data: reports } = await supabase
    .from('reports')
    .select('id, type, transcript, created_at, author_id, report_items(*)')
    .eq('object_id', id)
    .order('created_at', { ascending: false })

  const authorIds = [...new Set((reports ?? []).map(r => r.author_id as string))]
  const { data: authorProfiles } = authorIds.length
    ? await supabase.from('profiles').select('user_id, name').in('user_id', authorIds)
    : { data: [] }

  const authorMap: Record<string, string> = Object.fromEntries(
    (authorProfiles ?? []).map(p => [p.user_id, p.name])
  )

  return (
    <ObjectClient
      profile={profile}
      object={object}
      initialReports={reports ?? []}
      authorMap={authorMap}
    />
  )
}
