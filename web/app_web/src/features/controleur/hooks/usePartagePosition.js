import { useCallback, useEffect, useRef, useState } from "react";
import apiFetch from "../../../shared/services/api";

/** Une position est envoyée au serveur au plus toutes les 30 secondes. */
const INTERVALLE_ENVOI_MS = 30_000;

/**
 * Partage la position GPS du téléphone du contrôleur pendant un trajet.
 * Le navigateur demande l'autorisation la première fois. Le choix est
 * mémorisé : si la page est rechargée, le partage reprend tout seul.
 *
 * etat : "inactif" | "attente" | "actif" | "refuse" | "indisponible" | "termine"
 */
export function usePartagePosition(trajetId) {
  const cle = `partage-gps-${trajetId}`;
  const [actif, setActif] = useState(() => localStorage.getItem(cle) === "1");
  // Dernier état signalé par le GPS ("actif", "refuse", "indisponible"), null tant qu'on attend
  const [signal, setSignal] = useState(null);
  const [termine, setTermine] = useState(false);
  const [dernierEnvoi, setDernierEnvoi] = useState(null);
  const gpsDisponible = typeof navigator !== "undefined" && "geolocation" in navigator;
  const dernierEnvoiRef = useRef(0);

  const arreter = useCallback(() => {
    localStorage.removeItem(cle);
    setActif(false);
    setSignal(null);
  }, [cle]);

  const demarrer = useCallback(() => {
    localStorage.setItem(cle, "1");
    setActif(true);
    setSignal(null);
    setTermine(false);
  }, [cle]);

  useEffect(() => {
    if (!actif || !trajetId || !gpsDisponible) return undefined;

    const surveillance = navigator.geolocation.watchPosition(
      (pos) => {
        setSignal("actif");
        const maintenant = Date.now();
        if (maintenant - dernierEnvoiRef.current < INTERVALLE_ENVOI_MS) return;
        dernierEnvoiRef.current = maintenant;
        const vitesse = pos.coords.speed; // mètres par seconde, ou null
        apiFetch("/suivi/positions/", {
          method: "POST",
          body: JSON.stringify({
            trajet_id: trajetId,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            vitesse_kmh: vitesse != null ? vitesse * 3.6 : null,
          }),
        })
          .then(() => setDernierEnvoi(new Date()))
          .catch((e) => {
            // Départ terminé ou annulé : on arrête de partager
            if (/terminé/i.test(e.message)) {
              setTermine(true);
              arreter();
            }
          });
      },
      (err) => {
        setSignal(err.code === err.PERMISSION_DENIED ? "refuse" : "indisponible");
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 }
    );

    return () => navigator.geolocation.clearWatch(surveillance);
  }, [actif, trajetId, gpsDisponible, arreter]);

  // État affiché, calculé à partir de ce qui précède
  let etat = "inactif";
  if (termine) etat = "termine";
  else if (actif && !gpsDisponible) etat = "indisponible";
  else if (actif) etat = signal ?? "attente";

  return { actif, etat, dernierEnvoi, demarrer, arreter };
}
