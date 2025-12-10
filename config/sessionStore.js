const session = require('express-session');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const logger = require('./logger');

class SQLiteStore extends session.Store {
    constructor(options = {}) {
        super(options);
        this.dbPath = options.dbPath || path.join(process.cwd(), 'data', 'sessions.db');
        this.table = options.table || 'sessions';
        this.db = new sqlite3.Database(this.dbPath);
        this.init();
    }

    init() {
        this.db.run(`CREATE TABLE IF NOT EXISTS ${this.table} (
            sid TEXT PRIMARY KEY,
            sess JSON NOT NULL,
            expired DATETIME NOT NULL
        )`, (err) => {
            if (err) logger.error('Failed to create session table:', err);
            else logger.info('Session table initialized');
        });

        // Auto cleanup expired sessions every hour
        setInterval(() => this.cleanup(), 3600000); // 1 hour
    }

    get(sid, cb) {
        this.db.get(`SELECT sess FROM ${this.table} WHERE sid = ? AND expired > datetime('now')`, [sid], (err, row) => {
            if (err) return cb(err);
            if (!row) return cb();
            try {
                cb(null, JSON.parse(row.sess));
            } catch (e) {
                cb(e);
            }
        });
    }

    set(sid, sess, cb) {
        try {
            const maxAge = sess.cookie.maxAge || 86400000; // 1 day default
            const expired = new Date(Date.now() + maxAge).toISOString();
            const sessStr = JSON.stringify(sess);
            
            this.db.run(`INSERT OR REPLACE INTO ${this.table} (sid, sess, expired) VALUES (?, ?, ?)`,
                [sid, sessStr, expired],
                (err) => cb && cb(err)
            );
        } catch (e) {
            if (cb) cb(e);
        }
    }

    destroy(sid, cb) {
        this.db.run(`DELETE FROM ${this.table} WHERE sid = ?`, [sid], (err) => cb && cb(err));
    }

    touch(sid, sess, cb) {
        if (sess && sess.cookie && sess.cookie.maxAge) {
             const maxAge = sess.cookie.maxAge;
             const expired = new Date(Date.now() + maxAge).toISOString();
             this.db.run(`UPDATE ${this.table} SET expired = ? WHERE sid = ?`, [expired, sid], (err) => cb && cb(err));
        } else {
            cb && cb();
        }
    }

    cleanup() {
        this.db.run(`DELETE FROM ${this.table} WHERE expired < datetime('now')`, (err) => {
            if (err) logger.error('Failed to cleanup sessions:', err);
        });
    }
}

module.exports = SQLiteStore;
