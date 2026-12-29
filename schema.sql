-- Local development schema. Run as a database administrator, then configure a least-privilege application user separately.
CREATE DATABASE IF NOT EXISTS expense_tracker CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE expense_tracker;
CREATE TABLE IF NOT EXISTS user_data (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  balance DECIMAL(19,2) NOT NULL DEFAULT 0.00
);
CREATE TABLE IF NOT EXISTS transactions (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  amount DECIMAL(19,2) NOT NULL,
  type VARCHAR(20) NOT NULL,
  category VARCHAR(100) NOT NULL,
  date DATE NOT NULL,
  description VARCHAR(500),
  CONSTRAINT fk_transactions_user FOREIGN KEY (user_id) REFERENCES user_data(id),
  INDEX idx_transactions_user_date (user_id, date)
);
