# ADR 009 — Le portail 3D devient l'unique site

Date : 2026-12-22 · Statut : accepté (demande FRANKS)

## Contexte
Deux sites servis par le même collecteur : l'ancien (`web/`, `openlux`) et la refonte 3D (`web3d/`, `openlux-3d`).

## Décision
Le code 3D remplace l'ancien dans `web/`, servi sur `/`. Le chemin `/3d/`, le sidecar `tailscale-3d` et son volume sont supprimés.
Repris de l'ancien site : FR/EN/DE, export Excel, pages Entreprises, Secteurs, Statut, Connecteurs, Alertes.

## Conséquences
Une seule adresse, une seule interface à maintenir. L'ancien site reste dans l'historique git.
Le nœud Tailscale `openlux-3d` se retire à la main dans la console d'administration.
