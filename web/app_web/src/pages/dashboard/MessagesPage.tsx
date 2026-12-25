import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PenSquare, Send, MessageCircle, Ticket, User, MessageSquareWarning } from 'lucide-react'
import { AdminLayout } from '@/components/shared/AdminLayout'
import { SimpleModal } from '@/components/shared/SimpleModal'
import { champFiltre } from '@/components/shared/Pager'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import apiFetch from '@/shared/services/api'
import { useDashboardUser } from '@/shared/hooks/useDashboardUser'
import { EVENEMENT_MESSAGES_LUS } from '@/shared/hooks/useMessagesNonLus'
import { canAccessPath } from '@/app/navigation'
import { ilYA } from '@/lib/affichage'

interface Personne { id: number; nom: string; role: string }

interface Conversation {
  id: number
  sujet: string
  interlocuteurs: Personne[]
  dernier_message: string
  dernier_message_le: string
  non_lus: number
  dossier: {
    client_id: number | null
    client_nom: string | null
    numero_billet: string | null
    reclamation_id: number | null
    reclamation_sujet: string | null
  }
}

interface Message { id: number; texte: string; envoye_le: string; auteur: string; de_moi: boolean }

const BASE = '/sav/messagerie'
const RAFRAICHISSEMENT_MESSAGES_MS = 5_000
const RAFRAICHISSEMENT_LISTE_MS = 10_000

function heureMessage(iso: string) {
  const d = new Date(iso)
  const memeJour = d.toDateString() === new Date().toDateString()
  const h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return memeJour ? h : `${d.toLocaleDateString('fr-FR')} ${h}`
}

export default function MessagesPage() {
  const [params, setParams] = useSearchParams()
  const { isSuperAdmin, permissions } = useDashboardUser()
  const voirClients = canAccessPath('/dashboard/service-client/clients', { isSuperAdmin, permissions })

  const [conversations, setConversations] = useState<Conversation[]>([])
  const [ouverte, setOuverte] = useState<number | null>(Number(params.get('conversation')) || null)
  const [messages, setMessages] = useState<Message[]>([])
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const finRef = useRef<HTMLDivElement>(null)

  // Fenêtre « Nouveau message », pré-remplie si on arrive depuis une fiche client
  const [nouveau, setNouveau] = useState(params.get('nouveau') === '1')
  const [contacts, setContacts] = useState<Personne[] | null>(null)
  const [destinataire, setDestinataire] = useState('')
  const [sujet, setSujet] = useState(params.get('sujet') || '')
  const [premierMessage, setPremierMessage] = useState('')
  const dossierInitial = {
    client_id: params.get('client') ? Number(params.get('client')) : undefined,
    client_nom: params.get('clientNom') || undefined,
    numero_billet: params.get('billet') || undefined,
  }

  const chargerConversations = useCallback(() => {
    apiFetch(`${BASE}/conversations/`)
      .then((d: Conversation[]) => setConversations(d))
      .catch(e => setErreur(e.message))
  }, [])

  useEffect(() => {
    chargerConversations()
    const minuteur = setInterval(chargerConversations, RAFRAICHISSEMENT_LISTE_MS)
    return () => clearInterval(minuteur)
  }, [chargerConversations])

  useEffect(() => {
    if (nouveau && contacts === null) {
      apiFetch(`${BASE}/contacts/`).then(setContacts).catch(() => setContacts([]))
    }
  }, [nouveau, contacts])

  // Messages de la conversation ouverte : chargement complet, puis seulement les nouveaux
  useEffect(() => {
    if (!ouverte) return undefined
    let dernier: string | null = null
    let annule = false
    setMessages([])

    const charger = () => {
      const q = dernier ? `?apres=${encodeURIComponent(dernier)}` : ''
      apiFetch(`${BASE}/conversations/${ouverte}/messages/${q}`)
        .then((nouveaux: Message[]) => {
          if (annule || nouveaux.length === 0) return
          dernier = nouveaux[nouveaux.length - 1].envoye_le
          setMessages(prev => {
            const connus = new Set(prev.map(m => m.id))
            return [...prev, ...nouveaux.filter(m => !connus.has(m.id))]
          })
          window.dispatchEvent(new Event(EVENEMENT_MESSAGES_LUS))
        })
        .catch(e => setErreur(e.message))
    }
    charger()
    const minuteur = setInterval(charger, RAFRAICHISSEMENT_MESSAGES_MS)
    return () => {
      annule = true
      clearInterval(minuteur)
    }
  }, [ouverte])

  useEffect(() => {
    finRef.current?.scrollIntoView({ block: 'end' })
  }, [messages])

  const ouvrir = (id: number) => {
    setOuverte(id)
    setParams({ conversation: String(id) }, { replace: true })
    setConversations(cs => cs.map(c => (c.id === id ? { ...c, non_lus: 0 } : c)))
  }

  const envoyer = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!ouverte || !texte.trim() || envoi) return
    setEnvoi(true)
    try {
      const m: Message = await apiFetch(`${BASE}/conversations/${ouverte}/messages/`, {
        method: 'POST',
        body: JSON.stringify({ texte }),
      })
      setMessages(prev => [...prev, m])
      setTexte('')
      chargerConversations()
    } catch (err) {
      setErreur((err as Error).message)
    } finally {
      setEnvoi(false)
    }
  }

  // Entrée envoie, Maj + Entrée passe à la ligne
  const toucheZoneTexte = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      envoyer()
    }
  }

  const creer = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const c: Conversation = await apiFetch(`${BASE}/conversations/`, {
        method: 'POST',
        body: JSON.stringify({
          destinataire_id: Number(destinataire),
          sujet,
          texte: premierMessage,
          client_id: dossierInitial.client_id,
          numero_billet: dossierInitial.numero_billet,
        }),
      })
      setNouveau(false)
      setSujet('')
      setPremierMessage('')
      setDestinataire('')
      setConversations(cs => [c, ...cs])
      ouvrir(c.id)
    } catch (err) {
      setErreur((err as Error).message)
    }
  }

  const active = conversations.find(c => c.id === ouverte)

  return (
    <AdminLayout>
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-brand-ink">Messages</h1>
            <p className="mt-1 text-sm text-slate-600">
              Échangez directement entre le service client, les managers et les réceptionnistes de votre compagnie.
            </p>
          </div>
          <Button type="button" onClick={() => setNouveau(true)}>
            <PenSquare /> Nouveau message
          </Button>
        </div>

        {erreur && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erreur}</div>
        )}

        <div className="grid h-[calc(100vh-14rem)] min-h-[420px] grid-cols-1 overflow-hidden rounded-lg border border-[#E8DFD5] bg-white shadow-sm md:grid-cols-[320px_1fr]">
          {/* Liste des conversations */}
          <aside className="overflow-y-auto border-r border-[#EFE7DE]">
            {conversations.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                Aucune conversation. Cliquez sur « Nouveau message » pour écrire à un collègue.
              </p>
            ) : (
              conversations.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => ouvrir(c.id)}
                  className={cn(
                    'block w-full border-b border-[#EFE7DE] px-4 py-3 text-left transition-colors',
                    c.id === ouverte ? 'bg-brand-cream' : 'hover:bg-brand-cream/50'
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={cn('truncate text-sm text-brand-ink', c.non_lus > 0 && 'font-semibold')}>
                      {c.interlocuteurs.map(p => p.nom).join(', ') || 'Conversation'}
                    </span>
                    <span className="shrink-0 text-xs text-slate-500">{ilYA(c.dernier_message_le)}</span>
                  </div>
                  <p className="truncate text-xs font-medium text-slate-600">{c.sujet}</p>
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-xs text-slate-500">{c.dernier_message}</p>
                    {c.non_lus > 0 && (
                      <span className="shrink-0 rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-white">
                        {c.non_lus}
                      </span>
                    )}
                  </div>
                </button>
              ))
            )}
          </aside>

          {/* Conversation ouverte */}
          <section className="flex min-h-0 flex-col">
            {!active ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-slate-400">
                <MessageCircle className="h-10 w-10" />
                <p className="text-sm">Choisissez une conversation à gauche.</p>
              </div>
            ) : (
              <>
                <header className="border-b border-[#EFE7DE] px-5 py-3">
                  <p className="font-semibold text-brand-ink">{active.sujet}</p>
                  <p className="text-xs text-slate-500">
                    Avec {active.interlocuteurs.map(p => `${p.nom} (${p.role})`).join(', ')}
                  </p>
                  {(active.dossier.client_nom || active.dossier.numero_billet || active.dossier.reclamation_sujet) && (
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      {active.dossier.client_nom && (
                        voirClients && active.dossier.client_id ? (
                          <Link
                            to={`/dashboard/service-client/clients/${active.dossier.client_id}`}
                            className="flex items-center gap-1 rounded-full bg-brand-cream px-2.5 py-1 text-brand hover:text-brand-strong"
                          >
                            <User className="h-3.5 w-3.5" /> {active.dossier.client_nom}
                          </Link>
                        ) : (
                          <span className="flex items-center gap-1 rounded-full bg-brand-cream px-2.5 py-1 text-slate-700">
                            <User className="h-3.5 w-3.5" /> {active.dossier.client_nom}
                          </span>
                        )
                      )}
                      {active.dossier.numero_billet && (
                        <span className="flex items-center gap-1 rounded-full bg-brand-cream px-2.5 py-1 text-slate-700">
                          <Ticket className="h-3.5 w-3.5" /> Billet {active.dossier.numero_billet}
                        </span>
                      )}
                      {active.dossier.reclamation_sujet && (
                        <span className="flex items-center gap-1 rounded-full bg-brand-cream px-2.5 py-1 text-slate-700">
                          <MessageSquareWarning className="h-3.5 w-3.5" /> {active.dossier.reclamation_sujet}
                        </span>
                      )}
                    </div>
                  )}
                </header>

                <div className="flex-1 space-y-3 overflow-y-auto bg-brand-cream/40 px-5 py-4">
                  {messages.map(m => (
                    <div key={m.id} className={cn('flex', m.de_moi ? 'justify-end' : 'justify-start')}>
                      <div
                        className={cn(
                          'max-w-[75%] rounded-2xl px-4 py-2 text-sm shadow-sm',
                          m.de_moi ? 'rounded-br-sm bg-brand text-white' : 'rounded-bl-sm bg-white text-brand-ink'
                        )}
                      >
                        {!m.de_moi && <p className="mb-0.5 text-xs font-semibold text-brand">{m.auteur}</p>}
                        <p className="whitespace-pre-wrap break-words">{m.texte}</p>
                        <p className={cn('mt-1 text-right text-[11px]', m.de_moi ? 'text-white/70' : 'text-slate-400')}>
                          {heureMessage(m.envoye_le)}
                        </p>
                      </div>
                    </div>
                  ))}
                  <div ref={finRef} />
                </div>

                <form onSubmit={envoyer} className="flex items-end gap-2 border-t border-[#EFE7DE] p-3">
                  <textarea
                    rows={2}
                    value={texte}
                    onChange={e => setTexte(e.target.value)}
                    onKeyDown={toucheZoneTexte}
                    placeholder="Écrire un message… (Entrée pour envoyer, Maj + Entrée pour aller à la ligne)"
                    className="flex-1 resize-none rounded-md border border-[#E3D8CC] px-3 py-2 text-sm outline-none focus:border-brand-light focus:ring-2 focus:ring-brand-light/30"
                  />
                  <Button type="submit" disabled={envoi || !texte.trim()}>
                    <Send /> Envoyer
                  </Button>
                </form>
              </>
            )}
          </section>
        </div>
      </div>

      <SimpleModal open={nouveau} onClose={() => setNouveau(false)} title="Nouveau message">
        {contacts !== null && contacts.length === 0 ? (
          <p className="text-sm text-slate-600">
            Aucun collègue disponible. La messagerie relie le service client aux managers et aux réceptionnistes
            de votre compagnie.
          </p>
        ) : (
          <form onSubmit={creer} className="space-y-4">
            <label className="flex flex-col gap-1 text-sm text-slate-700">
              À qui ?
              <select required className={champFiltre} value={destinataire} onChange={e => setDestinataire(e.target.value)}>
                <option value="">Choisir un collègue…</option>
                {(contacts || []).map(c => (
                  <option key={c.id} value={c.id}>{c.nom} ({c.role})</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-slate-700">
              Sujet
              <input required maxLength={200} className={champFiltre} value={sujet} onChange={e => setSujet(e.target.value)} placeholder="Ex. : Remboursement d'un billet" />
            </label>
            {(dossierInitial.client_nom || dossierInitial.numero_billet) && (
              <p className="rounded-md bg-brand-cream px-3 py-2 text-xs text-slate-700">
                À propos de : {[dossierInitial.client_nom, dossierInitial.numero_billet && `billet ${dossierInitial.numero_billet}`].filter(Boolean).join(' · ')}
              </p>
            )}
            <label className="flex flex-col gap-1 text-sm text-slate-700">
              Message
              <textarea
                required
                rows={4}
                value={premierMessage}
                onChange={e => setPremierMessage(e.target.value)}
                className="resize-none rounded-md border border-[#E3D8CC] px-3 py-2 text-sm outline-none focus:border-brand-light focus:ring-2 focus:ring-brand-light/30"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setNouveau(false)}>Annuler</Button>
              <Button type="submit"><Send /> Envoyer</Button>
            </div>
          </form>
        )}
      </SimpleModal>
    </AdminLayout>
  )
}
