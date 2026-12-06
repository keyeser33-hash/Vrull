-- Vala 1 (V101; SPEC §0.3i): programet sipas nivelit. Shablloni nga i cili nisi programi
-- (`programs.template`) pranonte vetëm tre ID-të e para; shabllonet e reja refuzoheshin nga serveri,
-- dhe bashkë me programin edhe blloqet, ditët, cilësimet dhe seancat që varen prej tij. Kontrolli
-- pranon tani çdo ID të shkurtër me shkronja të vogla, shifra dhe "_", që një shabllon i ri të mos
-- kërkojë migrim. Vetëm zgjerim: asnjë rresht ekzistues nuk ndryshon.
alter table public.programs drop constraint if exists programs_template_check;
alter table public.programs
  add constraint programs_template_check check (template is null or template ~ '^[a-z0-9_]{1,40}$');
