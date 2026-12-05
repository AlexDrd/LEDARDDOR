-- Les joueurs arrivent au salon sans équipe : c'est l'animateur qui les place.
alter table players alter column team_id drop not null;
