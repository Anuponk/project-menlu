-- #1459: the health-cockpit database has no cockpit schema; production has it since #1217.
create schema if not exists lumen_cockpit;
