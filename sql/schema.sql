-- users who sign up
CREATE TABLE IF NOT EXISTS users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash CHAR(128) NOT NULL,
  salt CHAR(32) NOT NULL
);

-- each user can have many items
CREATE TABLE IF NOT EXISTS items (
  item_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(80) NOT NULL,
  category VARCHAR(30) NOT NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  finder_note VARCHAR(300) NOT NULL DEFAULT '',
  tag_code CHAR(8) NOT NULL UNIQUE,
  status ENUM('safe', 'lost') NOT NULL DEFAULT 'safe',
  photo VARCHAR(100) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- each item can have many reports from finders
CREATE TABLE IF NOT EXISTS reports (
  report_id INT AUTO_INCREMENT PRIMARY KEY,
  item_id INT NOT NULL,
  finder_name VARCHAR(60) NOT NULL,
  contact VARCHAR(120) NOT NULL DEFAULT '',
  message VARCHAR(1000) NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES items(item_id) ON DELETE CASCADE
);
