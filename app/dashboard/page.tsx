'use client'

import { createClient } from '@/lib/supabaseClient'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import {
    DndContext, closestCenter, PointerSensor, useSensor, useSensors, DragEndEvent
} from '@dnd-kit/core'
import {
    arrayMove, SortableContext, useSortable, verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { TaskDetailModal } from '@/app/components/TaskDetailModal'



type Task = {
    id: string
    title: string
    status: 'todo' | 'in_progress' | 'done'
    position: number
    team_id: string
}

const COLUMNS: { id: Task['status']; title: string }[] = [
    { id: 'todo', title: 'To Do' },
    { id: 'in_progress', title: 'In Progress' },
    { id: 'done', title: 'Done' },
]

function TaskCard({ task, onClick }: { task: Task; onClick: () => void }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id })
    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
    }

    return (
        <div
      ref= { setNodeRef }
    style = { style }
    {...attributes }
    {...listeners }
    onClick = { onClick }
    className = "p-3 bg-white border rounded-lg shadow-sm cursor-grab active:cursor-grabbing hover:shadow-md"
        >
        { task.title }
        </div>
  )
}

function Column({ id, title, tasks, onTaskClick }: { id: string; title: string; tasks: Task[]; onTaskClick: (t: Task) => void }) {
    return (
        <div className= "bg-gray-100 p-3 rounded-xl w-72 flex-shrink-0" >
        <h2 className="font-bold mb-3 text-gray-700" > { title } <span className = "text-sm font-normal"> { tasks.length } </span></h2>
            <SortableContext items={ tasks.map(t => t.id) } strategy = { verticalListSortingStrategy } >
                <div className="space-y-2 min-h-[100px]" >
                    { tasks.map(task => <TaskCard key={ task.id } task = { task } onClick = {() => onTaskClick(task)} />)
}
</div>
    </SortableContext>
    </div>
  )
}

export default function Dashboard() {
    const supabase = createClient()
    const router = useRouter()
    const [tasks, setTasks] = useState<Task[]>([])
    const [teamId, setTeamId] = useState<string | null>(null)
    const [selectedTask, setSelectedTask] = useState<Task | null>(null)
    const [newTaskTitle, setNewTaskTitle] = useState('')

    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))

    useEffect(() => {
        supabase.auth.getUser().then(async ({ data }) => {
            if (!data.user) return router.push('/login')

            let { data: profile } = await supabase.from('profiles').select('team_id').eq('id', data.user.id).single()

            if (!profile) { // Safety net agar trigger fail ho
                const { data: newTeam } = await supabase.from('teams').insert({ name: data.user.email + "'s Team", owner_id: data.user.id }).select().single()
                const { data: newProfile } = await supabase.from('profiles').insert({ id: data.user.id, email: data.user.email, team_id: newTeam.id, role: 'owner' }).select().single()
                profile = newProfile
                return
            }

            setTeamId(profile.team_id)
            loadTasks(profile.team_id)
            subscribeRealtime(profile.team_id)
        })
    }, [])

    const [inviteEmail, setInviteEmail] = useState('')

    const inviteUser = async () => {
        if (!inviteEmail || !teamId) return
        const { error } = await supabase.from('profiles').insert({
            email: inviteEmail,
            team_id: teamId,
            role: 'member',
            id: crypto.randomUUID() // Dummy ID, user signup ke baad match hoga
        })
        if (error) alert(error.message)
        else alert(`${inviteEmail} ko invite bhej diya. Usko signup karna hoga isi email se`)
        setInviteEmail('')
    }

    const loadTasks = async (tId: string) => {
        const { data } = await supabase.from('tasks').select('*').eq('team_id', tId).order('position')
        setTasks(data || [])
    }

    const subscribeRealtime = (tId: string) => {
        const channel = supabase.channel(`tasks:${tId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: `team_id=eq.${tId}` },
                (payload) => {
                    if (payload.eventType === 'INSERT') setTasks(t => [...t, payload.new as Task])
                    if (payload.eventType === 'UPDATE') setTasks(t => t.map(task => task.id === payload.new.id ? payload.new as Task : task))
                    if (payload.eventType === 'DELETE') setTasks(t => t.filter(task => task.id !== payload.old.id))
                })
            .subscribe()
        return () => { supabase.removeChannel(channel) }
    }

    const addTask = async () => {
        if (!newTaskTitle.trim() || !teamId) return
        const { data: user } = await supabase.auth.getUser()
        await supabase.from('tasks').insert({
            title: newTaskTitle,
            team_id: teamId,
            created_by: user.user!.id,
            status: 'todo',
            position: tasks.length
        })
        setNewTaskTitle('')
    }

    const handleDragEnd = async (event: DragEndEvent) => {
        const { active, over } = event
        if (!over) return

        const activeId = active.id as string
        const overId = over.id as string
        const oldIndex = tasks.findIndex(t => t.id === activeId)
        const newIndex = tasks.findIndex(t => t.id === overId)
        if (oldIndex === -1 || newIndex === -1) return

        const newTasks = arrayMove(tasks, oldIndex, newIndex)
        setTasks(newTasks)

        const draggedTask = newTasks[newIndex]
        const targetColumn = (over.data.current?.sortable?.containerId || over.id) as Task['status']
        const newStatus = COLUMNS.find(c => c.id === targetColumn)?.id || draggedTask.status

        await supabase.from('tasks').update({ status: newStatus, position: newIndex }).eq('id', activeId)
    }

    const tasksByStatus = COLUMNS.map(col => ({
        ...col,
        tasks: tasks.filter(t => t.status === col.id).sort((a, b) => a.position - b.position)
    }))

    return (
        <main className= "p-6 bg-gray-50 min-h-screen" >
        <div className="flex justify-between items-center mb-6" >
            <h1 className="text-2xl font-bold" > TaskFlow Board </h1>
                < button onClick = {() => supabase.auth.signOut().then(() => router.push('/login'))
}
className = "text-sm underline" > Logout </button>
    </div>

    < div className = "flex gap-2 mb-4" >
        <input value={ newTaskTitle } onChange = { e => setNewTaskTitle(e.target.value) }
placeholder = "Add new task..." className = "border rounded-lg px-3 py-2 w-72"
onKeyDown = { e => e.key === 'Enter' && addTask() } />
    <button onClick={ addTask } className = "bg-black text-white px-4 rounded-lg" > Add </button>
        </div> 
    < div className = "flex gap-2 mb-4" >
        <input value={ inviteEmail } onChange = { e => setInviteEmail(e.target.value) } placeholder = "Email to invite"
className = "border rounded-lg px-3 py-2 w-72" />
    <button onClick={ inviteUser } className = "bg-blue-600 text-white px-4 rounded-lg" > Invite </button>
        </div>
       

        < DndContext sensors = { sensors } collisionDetection = { closestCenter } onDragEnd = { handleDragEnd } >
            <div className="flex gap-4 overflow-x-auto pb-4" >
            {
                tasksByStatus.map(col => (
                    <Column key= { col.id } id = { col.id } title = { col.title } tasks = { col.tasks } onTaskClick = { setSelectedTask } />
          ))
            }
                </div>
                </DndContext>

{
    selectedTask && teamId && (
        <TaskDetailModal task={ selectedTask } teamId = { teamId } onClose = {() => setSelectedTask(null)
} />
      )}
</main>
  )
}