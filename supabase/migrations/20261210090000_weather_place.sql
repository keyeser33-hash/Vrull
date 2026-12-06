-- Vala 6 (SPEC §0.3n, V127): qyteti për motin te cilësimet e sinkronizuara. Vetëm shtesë.
-- `weather_place`: { name, lat, lon, country } nga Open-Meteo Geocoding; null = pa qytet (pa shtesë uji nga vapa).
-- Të dhënat e Health Connect (V125, V126) nuk vijnë këtu: mbeten në telefon.

alter table public.user_settings
  add column weather_place jsonb check (
    weather_place is null or (
      jsonb_typeof(weather_place) = 'object'
      and jsonb_typeof(weather_place -> 'name') = 'string'
      and char_length(weather_place ->> 'name') between 1 and 80
      and jsonb_typeof(weather_place -> 'lat') = 'number'
      and jsonb_typeof(weather_place -> 'lon') = 'number'
      and (weather_place ->> 'lat')::numeric between -90 and 90
      and (weather_place ->> 'lon')::numeric between -180 and 180
      and pg_column_size(weather_place) < 500
    )
  );

-- Kontrolli pas nisjes (vetëm lexim):
--   select column_name, data_type, column_default from information_schema.columns
--     where table_schema = 'public' and table_name = 'user_settings' and column_name = 'weather_place';
