'use client'
import { createClient } from '@/lib/supabaseClient'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function Login() {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const supabase = createClient()
    const router = useRouter()

    const signUp = async () => {
        const { data, error } = await supabase.auth.signUp({ email, password })
        if (error) alert(error.message)
        else {
            // New user = new team banao
            const { data: team } = await supabase.from('teams').insert({
                name: `${email}'s Team`,
                owner_id: data.user!.id
            }).select().single()

            await supabase.from('profiles').insert({
                id: data.user!.id,
                email,
                team_id: team.id
            })
            router.push('/dashboard')
        }
    }

    const signIn = async () => {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) alert(error.message)
        else router.push('/dashboard')
    }

    return (
        <div className= "flex min-h-screen items-center justify-center" >
        <div className="w-96 space-y-4 p-8 border rounded-lg" >
            <h1 className="text-2xl font-bold" > TaskFlow Login </h1>
                < input className = "w-full p-2 border rounded" placeholder = "Email" onChange = { e => setEmail(e.target.value) } />
                    <input className="w-full p-2 border rounded" type = "password" placeholder = "Password" onChange = { e => setPassword(e.target.value) } />
                        <button className="w-full bg-black text-white p-2 rounded" onClick = { signIn } > Sign In </button>
                            < button className = "w-full border p-2 rounded" onClick = { signUp } > Sign Up </button>
                                </div>
                                </div>
  )
}