import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { UserRound } from 'lucide-react'
import { AdminLayout } from '@/components/shared/AdminLayout'
import { DataTable } from '@/components/shared/DataTable'
import type { Column } from '@/components/shared/DataTable'
import { SimpleModal } from '@/components/shared/SimpleModal'
import { Etoiles } from '@/components/shared/Etoiles'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useDashboardUser } from '@/shared/hooks/useDashboardUser'
import apiFetch from '@/shared/services/api'

interface Chauffeur {
  id: number
  prenom: string
  nom: string
  photo: string | null
  telephone: string
  annees_experience: number
  actif: boolean
  note: number | null
  nb_avis: number
  bus: string[]
}

const FORM_VIDE = { prenom: '', nom: '', telephone: '', annees_experience: '0' }

function Photo({ url, taille = 40 }: { url: string | null; taille?: number }) {
  return url ? (
    <img src={url} alt="" style={{ width: taille, height: taille }} className="rounded-full object-cover" />
  ) : (
    <span style={{ width: taille, height: taille }} className="inline-flex items-center justify-center rounded-full bg-brand-cream text-brand">
      <UserRound width={taille * 0.55} height={taille * 0.55} />
    </span>
  )
}

export default function ChauffeursPage() {
  const { userRole, userEmail, handleLogout, hasPermission } = useDashboardUser()
  const peutCreer = hasPermission('bus.create')
  const peutModifier = hasPermission('bus.update')
  const peutDesactiver = hasPermission('bus.delete')

  const [liste, setListe] = useState<Chauffeur[]>([])
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)

  const [ouvert, setOuvert] = useState(false)
  const [edition, setEdition] = useState<Chauffeur | null>(null)
  const [form, setForm] = useState(FORM_VIDE)
  const [photo, setPhoto] = useState<File | null>(null)
  const [retirerPhoto, setRetirerPhoto] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreurForm, setErreurForm] = useState<string | null>(null)

  const charger = useCallback(() => {
    setLoading(true)
    setErreur(null)
    apiFetch('/transport/chauffeurs/')
      .then(d => setListe(Array.isArray(d) ? d : []))
      .catch(e => setErreur(e.message))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { charger() }, [charger])

  function ouvrir(c: Chauffeur | null) {
    setEdition(c)
    setForm(c ? { prenom: c.prenom, nom: c.nom, telephone: c.telephone, annees_experience: String(c.annees_experience) } : FORM_VIDE)
    setPhoto(null)
    setRetirerPhoto(false)
    setErreurForm(null)
    setOuvert(true)
  }

  async function enregistrer(e: FormEvent) {
    e.preventDefault()
    if (!form.prenom.trim() || !form.nom.trim()) {
      setErreurForm('Le prénom et le nom sont obligatoires.')
      return
    }
    if (photo && photo.size > 3 * 1024 * 1024) {
      setErreurForm('La photo ne doit pas dépasser 3 Mo.')
      return
    }
    const donnees = new FormData()
    donnees.append('prenom', form.prenom.trim())
    donnees.append('nom', form.nom.trim())
    donnees.append('telephone', form.telephone.trim())
    donnees.append('annees_experience', String(Math.max(0, Number(form.annees_experience) || 0)))
    if (photo) donnees.append('photo', photo)
    if (retirerPhoto && !photo) donnees.append('supprimer_photo', '1')

    setEnvoi(true)
    setErreurForm(null)
    try {
      await apiFetch(edition ? `/transport/chauffeurs/${edition.id}/` : '/transport/chauffeurs/', {
        method: edition ? 'PATCH' : 'POST',
        body: donnees,
      })
      setOuvert(false)
      charger()
    } catch (err) {
      setErreurForm(err instanceof Error ? err.message : "Erreur lors de l'enregistrement.")
    } finally {
      setEnvoi(false)
    }
  }

  async function desactiver(c: Chauffeur) {
    if (!c.actif || !window.confirm(`Désactiver la fiche de ${c.prenom} ${c.nom} ?`)) return
    try {
      await apiFetch(`/transport/chauffeurs/${c.id}/`, { method: 'DELETE' })
      charger()
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Erreur')
    }
  }

  const colonnes: Column<Chauffeur>[] = [
    {
      key: 'prenom',
      label: 'Chauffeur',
      sortable: true,
      render: (_, c) => (
        <span className="flex items-center gap-3">
          <Photo url={c.photo} />
          <span>
            <span className="block font-medium text-slate-900">{c.prenom} {c.nom}</span>
            {c.telephone && <span className="block text-xs text-slate-500">{c.telephone}</span>}
          </span>
        </span>
      ),
    },
    { key: 'annees_experience', label: 'Expérience', sortable: true, render: v => `${v} an${v > 1 ? 's' : ''}` },
    { key: 'note', label: 'Note de conduite', sortable: true, render: (_, c) => <Etoiles note={c.note} nombre={c.nb_avis} /> },
    { key: 'bus', label: 'Bus habituel', render: (v: string[]) => (v.length ? v.join(', ') : <span className="text-slate-400">Aucun</span>) },
    { key: 'actif', label: 'Statut', render: v => <Badge variant={v ? 'success' : 'destructive'}>{v ? 'Actif' : 'Inactif'}</Badge> },
  ]

  return (
    <AdminLayout userRole={userRole} userEmail={userEmail} onLogout={handleLogout}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Chauffeurs</h1>
          <p className="mt-1 text-sm text-slate-600">
            Les voyageurs voient le prénom, la photo, l'expérience et la note de conduite du chauffeur avant de réserver.
            Le téléphone reste interne.
          </p>
        </div>

        {erreur && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erreur}</div>
        )}

        <DataTable
          columns={colonnes}
          data={liste}
          loading={loading}
          onAdd={peutCreer ? () => ouvrir(null) : undefined}
          onEdit={peutModifier ? ouvrir : undefined}
          onDelete={peutDesactiver ? desactiver : undefined}
          emptyMessage="Aucun chauffeur. Ajoutez les chauffeurs de la compagnie, puis attribuez-les à leurs bus."
        />
      </div>

      <SimpleModal open={ouvert} onClose={() => setOuvert(false)} title={edition ? 'Modifier le chauffeur' : 'Nouveau chauffeur'}>
        <form onSubmit={enregistrer} className="space-y-4">
          {erreurForm && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{erreurForm}</div>
          )}

          <div className="flex items-center gap-4">
            <Photo url={photo ? URL.createObjectURL(photo) : retirerPhoto ? null : edition?.photo ?? null} taille={64} />
            <div className="space-y-1 text-sm">
              <label className="inline-block cursor-pointer rounded-md border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50">
                Choisir une photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={e => setPhoto(e.target.files?.[0] ?? null)}
                />
              </label>
              {(photo || (edition?.photo && !retirerPhoto)) && (
                <button
                  type="button"
                  className="ml-2 text-red-600 hover:underline"
                  onClick={() => { setPhoto(null); setRetirerPhoto(true) }}
                >
                  Retirer
                </button>
              )}
              <p className="text-xs text-slate-500">Photo de face, 3 Mo au maximum.</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Prénom</label>
              <Input required value={form.prenom} onChange={e => setForm(f => ({ ...f, prenom: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Nom</label>
              <Input required value={form.nom} onChange={e => setForm(f => ({ ...f, nom: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Téléphone (interne)</label>
              <Input value={form.telephone} onChange={e => setForm(f => ({ ...f, telephone: e.target.value }))} placeholder="70 00 00 00" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Années d'expérience</label>
              <Input type="number" min={0} max={60} value={form.annees_experience} onChange={e => setForm(f => ({ ...f, annees_experience: e.target.value }))} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOuvert(false)}>Annuler</Button>
            <Button type="submit" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</Button>
          </div>
        </form>
      </SimpleModal>
    </AdminLayout>
  )
}
