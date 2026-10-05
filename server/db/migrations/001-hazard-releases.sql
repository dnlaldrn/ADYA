CREATE EXTENSION IF NOT EXISTS postgis;
CREATE TABLE IF NOT EXISTS hazard_releases (
 release_id text PRIMARY KEY, status text NOT NULL CHECK (status IN ('candidate','accepted','published','quarantined')),
 context jsonb NOT NULL, manifest jsonb, validation jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS source_components (component_id text PRIMARY KEY, record jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS release_components (release_id text REFERENCES hazard_releases, component_id text REFERENCES source_components, PRIMARY KEY(release_id,component_id));
CREATE TABLE IF NOT EXISTS pilot_boundaries (boundary_id text PRIMARY KEY, record jsonb NOT NULL, geom geometry(MultiPolygon,4326) NOT NULL CHECK(ST_IsValid(geom)));
CREATE TABLE IF NOT EXISTS hazard_features (component_id text REFERENCES source_components, feature_id text NOT NULL, attributes jsonb NOT NULL, geom geometry(MultiPolygon,4326) NOT NULL CHECK(ST_IsValid(geom)), PRIMARY KEY(component_id,feature_id));
CREATE TABLE IF NOT EXISTS coverage_areas (component_id text REFERENCES source_components, feature_id text NOT NULL, geom geometry(MultiPolygon,4326) NOT NULL CHECK(ST_IsValid(geom)), PRIMARY KEY(component_id,feature_id));
CREATE TABLE IF NOT EXISTS nodata_areas (component_id text REFERENCES source_components, feature_id text NOT NULL, geom geometry(MultiPolygon,4326) NOT NULL CHECK(ST_IsValid(geom)), PRIMARY KEY(component_id,feature_id));
CREATE INDEX IF NOT EXISTS hazard_features_geom ON hazard_features USING gist(geom);
CREATE INDEX IF NOT EXISTS coverage_areas_geom ON coverage_areas USING gist(geom);
CREATE INDEX IF NOT EXISTS nodata_areas_geom ON nodata_areas USING gist(geom);
CREATE INDEX IF NOT EXISTS pilot_boundaries_geom ON pilot_boundaries USING gist(geom);
CREATE TABLE IF NOT EXISTS current_release (singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), release_id text NOT NULL REFERENCES hazard_releases);
CREATE TABLE IF NOT EXISTS import_runs (run_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, release_id text NOT NULL, status text NOT NULL, diagnostic jsonb NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now());
CREATE OR REPLACE FUNCTION protect_immutable_hazard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Immutable hazard data cannot be changed; import a new identity';
END $$;
CREATE OR REPLACE FUNCTION protect_frozen_component_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME = 'release_components' THEN
  IF NOT EXISTS(SELECT 1 FROM hazard_releases WHERE release_id=NEW.release_id AND status='candidate') THEN
   RAISE EXCEPTION 'Only candidate releases may acquire components';
  END IF;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM release_components rc JOIN hazard_releases r USING(release_id) WHERE rc.component_id=NEW.component_id AND r.status='candidate')
   OR EXISTS(SELECT 1 FROM release_components rc JOIN hazard_releases r USING(release_id) WHERE rc.component_id=NEW.component_id AND r.status IN ('accepted','published')) THEN
   RAISE EXCEPTION 'Accepted component geometry is frozen';
  END IF;
 END IF;
 RETURN NEW;
END $$;
DO $$ DECLARE name text; BEGIN
 FOREACH name IN ARRAY ARRAY['release_components','hazard_features','coverage_areas','nodata_areas'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname=name || '_frozen_insert' AND tgrelid=to_regclass(format('%I.%I',current_schema(),name))) THEN
   EXECUTE format('CREATE TRIGGER %I BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION protect_frozen_component_insert()', name || '_frozen_insert', name);
  END IF;
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION protect_release_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Release identities must be retained'; END IF;
 IF NEW.release_id IS DISTINCT FROM OLD.release_id OR NEW.context IS DISTINCT FROM OLD.context OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
  RAISE EXCEPTION 'Release context is immutable';
 END IF;
 IF OLD.status='published' OR NOT ((OLD.status='candidate' AND NEW.status IN ('accepted','quarantined')) OR (OLD.status='accepted' AND NEW.status='published' AND NEW.manifest IS NOT NULL AND NEW.validation IS NOT NULL)) THEN
  RAISE EXCEPTION 'Invalid release transition';
 END IF;
 RETURN NEW;
END $$;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='hazard_release_identity' AND tgrelid=to_regclass(format('%I.hazard_releases',current_schema()))) THEN
  CREATE TRIGGER hazard_release_identity BEFORE UPDATE OR DELETE ON hazard_releases FOR EACH ROW EXECUTE FUNCTION protect_release_identity();
 END IF;
END $$;
DO $$ DECLARE name text; BEGIN
 FOREACH name IN ARRAY ARRAY['source_components','release_components','pilot_boundaries','hazard_features','coverage_areas','nodata_areas'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname=name || '_immutable' AND tgrelid=to_regclass(format('%I.%I',current_schema(),name))) THEN
   EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION protect_immutable_hazard()', name || '_immutable', name);
  END IF;
 END LOOP;
END $$;
