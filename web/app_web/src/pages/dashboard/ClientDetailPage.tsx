import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Phone, Mail, CalendarDays, MessageCircle } from 'lucide-react'
import { AdminLayout } from '@/components/shared/AdminLayout'
import { Panel, PanelEmpty } from '@/components/shared/Panel'
import { Badge } from '@/components/ui/badge'
import apiFetch from '@/shared/services/api'
import { dateHeure, montant } from '@/lib/affichage'
import { useDashboardUser } from '@/shared/hooks/useDashboardUser'
import { canAccessPath } from '@/app/navigation'

interface Reservation {
  id: number
  reservee_le: string
  statut: 'EN_ATTENTE' | 'CONFIRMEE' | 'ANNULEE' | 'EXPIREE'
  statut_label: string
  montant: number
  depart: { id: number; depart_prevu: string; statut_label: string; ligne: string; bus: string }
  billet: null | {
    numero: string
    etat: string
    paiement: string
    moyen_paiement: string
    siege: string | null
    de: string | null
    a: string | null
    embarque_le: string | null
    source: string
  }
}

interface Fiche {
  id: number
  nom: string
  email: string
  telephone: string
  inscrit_le: string
  resume: { reservations: number; confirmees: number; annulees: number; montant_total: number }
  reservations: Reservation[]
  reclamations: { id: number; sujet: string; statut: string; cree_le: string }[]
}

const COULEURS_RESERVATION: Record<string, string> = {
  CONFIRMEE: 'border-emerald-300 text-emerald-700',
  EN_ATTENTE: 'border-amber-300 text-amber-800',
  ANNULEE: 'border-red-300 text-red-700',
  EXPIREE: 'border-slate-300 text-slate-600',
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-sm text-brand-ink">{children}</p>
    </div>
  )
}

export default function ClientDetailPage() {
  const { id } = useParams()
  const [fiche, setFiche] = useState<Fiche | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const { isSuperAdmin, permissions } = useDashboardUser()
  const messagerie = canAccessPath('/dashboard/messages', { isSuperAdmin, permissions })

  /** Lien vers « Nouveau message », pré-rempli avec ce client (et un billet). */
  const ecrire = (f: Fiche, billet?: string) => {
    const q = new URLSearchParams({ nouveau: '1', client: String(f.id), clientNom: f.nom, sujet: `Client ${f.nom}` })
    if (billet) {
      q.set('billet', billet)
      q.set('sujet', `Billet ${billet} (${f.nom})`)
    }
    return `/dashboard/messages?${q}`
  }

  useEffect(() => {
    apiFetch(`/sav/clients/${id}/`).then(setFiche).catch(e => setErreur(e.message))
  }, [id])

  return (
    <AdminLayout>
      <div className="space-y-6">
        <Link to="/dashboard/service-client/clients" className="inline-flex items-center gap-1 text-sm text-brand hover:text-brand-strong">
          <ArrowLeft className="h-4 w-4" /> Retour à la liste des clients
        </Link>

        {erreur && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erreur}</div>
        )}

        {!fiche && !erreur && <p className="py-16 text-center text-slate-500">Chargement…</p>}

        {fiche && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-brand-ink">{fiche.nom}</h1>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
                  {fiche.telephone && (
                    <a href={`tel:${fiche.telephone}`} className="flex items-center gap-1.5 hover:text-brand">
                      <Phone className="h-4 w-4" /> {fiche.telephone}
                    </a>
                  )}
                  {fiche.email && (
                    <a href={`mailto:${fiche.email}`} className="flex items-center gap-1.5 hover:text-brand">
                      <Mail className="h-4 w-4" /> {fiche.email}
                    </a>
                  )}
                  <span className="flex items-center gap-1.5">
                    <CalendarDays className="h-4 w-4" /> Inscrit le {new Date(fiche.inscrit_le).toLocaleDateString('fr-FR')}
                  </span>
                </div>
                {messagerie && (
                  <Link
                    to={ecrire(fiche)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-brand-light px-3 py-1.5 text-sm text-brand hover:bg-brand-cream"
                  >
                    <MessageCircle className="h-4 w-4" /> Écrire à un collègue à propos de ce client
                  </Link>
                )}
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg bg-brand px-4 py-2 text-white">
                  <p className="text-xl font-bold">{fiche.resume.reservations}</p>
                  <p className="text-xs text-white/80">réservations</p>
                </div>
                <div className="rounded-lg bg-brand px-4 py-2 text-white">
                  <p className="text-xl font-bold">{fiche.resume.annulees}</p>
                  <p className="text-xs text-white/80">annulées</p>
                </div>
                <div className="rounded-lg bg-brand px-4 py-2 text-white">
                  <p className="text-xl font-bold">{montant(fiche.resume.montant_total)}</p>
                  <p className="text-xs text-white/80">dépensés</p>
                </div>
              </div>
            </div>

            <Panel title="Réservations" bodyClassName="space-y-3">
              {fiche.reservations.length === 0 ? (
                <PanelEmpty>Aucune réservation.</PanelEmpty>
              ) : (
                fiche.reservations.map(r => (
                  <article key={r.id} className="rounded-lg border border-[#EFE7DE] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-brand-ink">
                          {r.billet?.de && r.billet?.a ? `${r.billet.de} → ${r.billet.a}` : r.depart.ligne}
                        </p>
                        <p className="text-xs text-slate-500">
                          Départ prévu le {dateHeure(r.depart.depart_prevu)} · Ligne {r.depart.ligne}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        {messagerie && r.billet && (
                          <Link to={ecrire(fiche, r.billet.numero)} className="text-xs text-brand hover:text-brand-strong">
                            En parler à un collègue
                          </Link>
                        )}
                        <Badge variant="outline" className={COULEURS_RESERVATION[r.statut]}>
                          Réservation {r.statut_label.toLowerCase()}
                        </Badge>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#EFE7DE] pt-3 sm:grid-cols-4">
                      <Info label="Bus">{r.depart.bus}</Info>
                      <Info label="État du départ">{r.depart.statut_label}</Info>
                      <Info label="Réservée le">{dateHeure(r.reservee_le)}</Info>
                      <Info label="Montant">{montant(r.montant || 0)}</Info>
                      {r.billet ? (
                        <>
                          <Info label="Billet n°">{r.billet.numero}</Info>
                          <Info label="Siège">{r.billet.siege || '—'}</Info>
                          <Info label="Paiement">{r.billet.paiement} ({r.billet.moyen_paiement})</Info>
                          <Info label="Embarquement">
                            {r.billet.embarque_le ? `Monté à bord le ${dateHeure(r.billet.embarque_le)}` : 'Pas encore monté'}
                          </Info>
                        </>
                      ) : (
                        <Info label="Billet">Pas encore émis</Info>
                      )}
                    </div>
                  </article>
                ))
              )}
            </Panel>

            <Panel title="Réclamations" moreHref="/dashboard/support/tickets">
              {fiche.reclamations.length === 0 ? (
                <PanelEmpty>Ce client n'a fait aucune réclamation.</PanelEmpty>
              ) : (
                <ul className="divide-y divide-[#EFE7DE]">
                  {fiche.reclamations.map(t => (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className="text-brand-ink">{t.sujet}</span>
                      <span className="flex items-center gap-3 text-xs text-slate-500">
                        {dateHeure(t.cree_le)}
                        <Badge variant="secondary">{t.statut}</Badge>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </>
        )}
      </div>
    </AdminLayout>
  )
}
