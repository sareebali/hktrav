CREATE TABLE IF NOT EXISTS routes (
  co CHAR(3) NOT NULL,
  route VARCHAR(8) NOT NULL,
  bound CHAR(1) NOT NULL,
  service_type TINYINT NOT NULL,
  orig_en VARCHAR(120),
  orig_tc VARCHAR(120),
  orig_sc VARCHAR(120),
  dest_en VARCHAR(120),
  dest_tc VARCHAR(120),
  dest_sc VARCHAR(120),
  operator VARCHAR(8) NOT NULL,
  PRIMARY KEY (co, route, bound, service_type),
  INDEX (dest_en),
  INDEX (orig_en)
);

CREATE TABLE IF NOT EXISTS stops (
  co CHAR(3) NOT NULL,
  stop_id VARCHAR(16) NOT NULL,
  name_en VARCHAR(160),
  name_tc VARCHAR(160),
  name_sc VARCHAR(160),
  lat DECIMAL(9,6),
  lng DECIMAL(9,6),
  PRIMARY KEY (co, stop_id),
  INDEX (lat, lng)
);

CREATE TABLE IF NOT EXISTS route_stops (
  co CHAR(3) NOT NULL,
  route VARCHAR(8) NOT NULL,
  bound CHAR(1) NOT NULL,
  service_type TINYINT NOT NULL,
  seq SMALLINT NOT NULL,
  stop_id VARCHAR(16) NOT NULL,
  fare DECIMAL(5,1) NULL,
  partner_stop_id VARCHAR(16) NULL,
  partner_bound CHAR(1) NULL,
  PRIMARY KEY (co, route, bound, service_type, seq),
  INDEX (co, stop_id)
);

CREATE TABLE IF NOT EXISTS timetables (
  id INT AUTO_INCREMENT PRIMARY KEY,
  co CHAR(3) NOT NULL,
  route VARCHAR(8) NOT NULL,
  bound CHAR(1) NOT NULL,
  service_type TINYINT NOT NULL,
  day_type ENUM('WD', 'SAT', 'SUN') NOT NULL,
  start_time CHAR(5) NOT NULL,
  end_time CHAR(5) NULL,
  headway_min SMALLINT NULL,
  INDEX (co, route, bound, service_type)
);

CREATE TABLE IF NOT EXISTS import_runs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  finished_at DATETIME,
  counts JSON
);

CREATE TABLE IF NOT EXISTS route_shapes (
  co CHAR(3) NOT NULL,
  route VARCHAR(8) NOT NULL,
  bound CHAR(1) NOT NULL,
  service_type TINYINT NOT NULL,
  path MEDIUMTEXT NOT NULL,
  PRIMARY KEY (co, route, bound, service_type)
);

CREATE TABLE IF NOT EXISTS places (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  squashed VARCHAR(200) NOT NULL,
  kind VARCHAR(80),
  address VARCHAR(300),
  name_zh VARCHAR(200),
  squashed_zh VARCHAR(200),
  address_zh VARCHAR(300),
  lat DECIMAL(9,6) NOT NULL,
  lng DECIMAL(9,6) NOT NULL,
  confidence FLOAT
);

CREATE INDEX places_squashed ON places (squashed);

CREATE TABLE IF NOT EXISTS place_sources (
  source VARCHAR(20) NOT NULL PRIMARY KEY,
  version VARCHAR(40) NOT NULL
);

ALTER TABLE routes ADD COLUMN orig_tc VARCHAR(120);

ALTER TABLE routes ADD COLUMN orig_sc VARCHAR(120);

ALTER TABLE routes ADD COLUMN dest_tc VARCHAR(120);

ALTER TABLE routes ADD COLUMN dest_sc VARCHAR(120);

ALTER TABLE stops ADD COLUMN name_tc VARCHAR(160);

ALTER TABLE stops ADD COLUMN name_sc VARCHAR(160);

ALTER TABLE places ADD COLUMN name_zh VARCHAR(200);

ALTER TABLE places ADD COLUMN squashed_zh VARCHAR(200);

ALTER TABLE places ADD COLUMN address_zh VARCHAR(300);
