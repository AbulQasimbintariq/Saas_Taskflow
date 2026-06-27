'use client'
import { createClient } from '@/lib/supabaseClient'
import { useEffect, useRef, useState } from 'react'

type Task = { id: string; title: string }
type Comment = { id: string; content: string; user_id: string; created_at: string; profiles: { email: string } }
type Profile = { id: string; email: string }

export function TaskDetailModal({ task, teamId, onClose }: { task: Task; teamId: string; onClose: () => void }) {
    const supabase = createClient()
    const [comments, setComments] = useState<Comment[]>([])
    const [text, setText] = useState('')
    const [teamMembers, setTeamMembers] = useState<Profile[]>([])
    const [showMentions, setShowMentions] = useState(false)
    const [mentionQuery, setMentionQuery] = useState('')
    const inputRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        loadComments()
        loadTeamMembers()
        const channel = supabase.channel(`comments:${task.id}`)
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comments', filter: `task_id=eq.${task.id}` },
                (payload) => loadComments()) // Reload to get profile join
            .subscribe()
        return () => { supabase.removeChannel(channel) }
    }, [task.id])

    const loadComments = async () => {
        const { data } = await supabase.from('comments')
            .select('*, profiles(email)')
            .eq('task_id', task.id)
            .order('created_at')
        setComments(data || [])
    }

    const loadTeamMembers = async () => {
        const { data } = await supabase.from('profiles').select('id, email').eq('team_id', teamId)
        setTeamMembers(data || [])
    }

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value
        setText(value)
        const atIndex = value.lastIndexOf('@')
        if (atIndex !== -1 && atIndex === value.length - 1) {
            setShowMentions(true)
            setMentionQuery('')
        } else if (atIndex !== -1) {
            setMentionQuery(value.substring(atIndex + 1))
        } else {
            setShowMentions(false)
        }
    }

    const selectMention = (email: string) => {
        const atIndex = text.lastIndexOf('@')
        setText(text.substring(0, atIndex) + `@${email} `)
        setShowMentions(false)
        inputRef.current?.focus()
    }

    const sendComment = async () => {
        if (!text.trim()) return
        const { data: user } = await supabase.auth.getUser()
        await supabase.from('comments').insert({ task_id: task.id, user_id: user.user!.id, content: text })
        setText('')
    }

    const filteredMembers = teamMembers.filter(m => m.email.toLowerCase().includes(mentionQuery.toLowerCase()))

    return (
        <div className= "fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50" onClick = { onClose } >
            <div className="bg-white w-[500px] h-[600px] rounded-xl p-4 flex-col shadow-2xl" onClick = { e => e.stopPropagation() } >
                <h2 className="text-xl font-bold mb-2 border-b pb-2" > { task.title } </h2>

                    < div className = "flex-1 overflow-y-auto space-y-3 py-2" >
                    {
                        comments.map(c => (
                            <div key= { c.id } className = "flex gap-2" >
                            <div className="w-8 h-8 rounded-full bg-gray-300 flex-shrink-0" > </div>
                            < div >
                        <p className="font-semibold text-sm" > { c.profiles.email } </p>
                        < p className = "text-sm bg-gray-100 p-2 rounded-lg" > { c.content } </p>
                        </div>
                        </div>
                        ))
                    }
                        </div>

                        < div className = "relative mt-2" >
                            { showMentions && filteredMembers.length > 0 && (
                                <div className="absolute bottom-full mb-2 w-full bg-white border rounded-lg shadow-lg max-h-40 overflow-y-auto" >
                                {
                                    filteredMembers.map(m => (
                                        <div key= { m.id } onClick = {() => selectMention(m.email)} className = "p-2 hover:bg-gray-100 cursor-pointer" >
                                            { m.email }
                                            </div>
              ))
}
</div>
          )}
<div className="flex gap-2" >
    <input ref={ inputRef } value = { text } onChange = { handleInputChange } placeholder = "Comment... use @ to mention"
className = "flex-1 border rounded-lg px-3 py-2" onKeyDown = { e => e.key === 'Enter' && !e.shiftKey && sendComment() } />
    <button onClick={ sendComment } className = "bg-black text-white px-4 rounded-lg font-semibold" > Send </button>
        </div>
        </div>
        </div>
        </div>
  )
}