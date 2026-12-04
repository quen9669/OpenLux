"""Rôle : Chargement du registre config/sources.toml (validé Pydantic) et de config/catalog.toml.
Entrées/Sorties : Lit un fichier TOML et produit des dictionnaires de SourceConfig typés.
Hors-scope : N'effectue aucun appel réseau ni ne stocke d'état de collecte.
"""

from __future__ import annotations

import tomllib
from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field


class EndpointConfig(BaseModel):
    url: str
    headers: dict[str, str] = Field(default_factory=dict)
    auth_env_var: str | None = None
    follow: str | None = (
        None  # POURQUOI : chemin JSON (ex. resources.0.url) vers l'URL à télécharger
    )
    parser: str | None = None  # POURQUOI : un backup peut avoir un format différent du primaire


class QualityConfig(BaseModel):
    min_rows: int = 0
    max_rows: int | None = None  # POURQUOI : au-delà, la page de l'API est pleine => tronquée
    required_fields: list[str] = Field(default_factory=list)
    # POURQUOI : la fraîcheur de collecte (SLA) ne dit rien de l'âge des données : une source qui
    # répond mais republie du vieux contenu, ou ne renvoie plus rien (flux muet) passe en ATTENTION
    max_data_age_days: float | None = None
    freshness_column: str | None = None  # "gold_table.colonne" ; l'âge part du début de la période


class SourceConfig(BaseModel):
    id: str
    domain: str
    description: str
    semantic_summary: str = ""
    known_limitations: str = ""
    parser: str
    cadence_minutes: int
    sla_minutes: int
    retention_days: int = 90
    license_spdx: str = "CC0-1.0"
    commercial_use_safe: bool = True
    publish_opendata_lu: bool = True
    data_origin: str = "official"  # official | model | community | press
    factual_only: bool = False
    primary: EndpointConfig
    backup: EndpointConfig | None = None
    quality: QualityConfig = Field(default_factory=QualityConfig)


def load_sources_config(path: str | Path = "config/sources.toml") -> dict[str, SourceConfig]:
    p = Path(path)
    if not p.exists():
        raise FileNotFoundError(f"Config introuvable : {p}")
    with p.open("rb") as f:
        data: dict[str, Any] = tomllib.load(f)
    return {src.id: src for r in data.get("sources", []) if (src := SourceConfig.model_validate(r))}


def load_catalog_config(path: str | Path = "config/catalog.toml") -> dict[str, Any]:
    """Métadonnées éditoriales des tables Gold (titres, thèmes, HVD, colonnes)."""
    with Path(path).open("rb") as f:
        return tomllib.load(f)


def get_source_config(source_id: str, path: str | Path = "config/sources.toml") -> SourceConfig:
    sources = load_sources_config(path)
    if source_id not in sources:
        raise KeyError(f"Source inconnue dans {path} : '{source_id}'")
    return sources[source_id]
