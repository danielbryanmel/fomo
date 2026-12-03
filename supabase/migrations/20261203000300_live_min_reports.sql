-- Beta com pouca gente: mostrar a lotação já a partir do 1º relato (o card avisa quando ainda são poucos).
alter table public.live_config alter column min_reports_to_show set default 1;
update public.live_config set min_reports_to_show = 1;
