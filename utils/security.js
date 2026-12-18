const crypto = require('crypto');

const SESSION_COOKIE_NAME = 'cb_session';
const SESSION_TTL_DAYS = 7;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derivedKey}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, originalHex] = storedHash.split(':');
  if (!salt || !originalHex) return false;
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  const originalBuffer = Buffer.from(originalHex, 'hex');
  if (derivedBuffer.length !== originalBuffer.length) return false;
  return crypto.timingSafeEqual(derivedBuffer, originalBuffer);
}

function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function parseCookies(headerValue) {
  const cookies = {};
  if (!headerValue) return cookies;
  const pairs = headerValue.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch (_) {
      cookies[key] = val;
    }
  }
  return cookies;
}

function normalizeRollNumber(rollNumber) {
  return String(rollNumber || '').trim().toUpperCase();
}

function sanitizeStudent(row) {
  if (!row) return null;
  return {
    id: row.id,
    studentName: row.student_name,
    rollNumber: row.roll_number,
    department: row.department,
    yearOfStudy: row.year_of_study,
    mobileNumber: row.mobile_number,
    createdAt: row.created_at
  };
}

function validateSignupInput(body) {
  const studentName = String(body.studentName || '').trim();
  const rollNumber = normalizeRollNumber(body.rollNumber);
  const department = String(body.department || '').trim();
  const yearOfStudy = String(body.yearOfStudy || '').trim();
  const mobileNumber = String(body.mobileNumber || '').trim().replace(/\s+/g, '');
  const password = String(body.password || '');
  const confirmPassword = String(body.confirmPassword || '');

  if (studentName.length < 2 || studentName.length > 80) {
    return { error: 'Student Name must be between 2 and 80 characters.' };
  }
  if (!/^[A-Z0-9-]{3,24}$/.test(rollNumber)) {
    return { error: 'Roll Number must be 3-24 alphanumeric characters (hyphens allowed).' };
  }
  if (!department || department.length < 2 || department.length > 60) {
    return { error: 'Please select or enter a valid Department.' };
  }
  if (!yearOfStudy) {
    return { error: 'Please select your Year of Study.' };
  }
  if (!/^[6-9]\d{9}$/.test(mobileNumber) && !/^\d{10}$/.test(mobileNumber)) {
    return { error: 'Mobile Number must be a valid 10-digit number.' };
  }
  if (password.length < 6 || password.length > 72) {
    return { error: 'Password must be between 6 and 72 characters.' };
  }
  if (password !== confirmPassword) {
    return { error: 'Passwords do not match.' };
  }

  return {
    data: {
      studentName,
      rollNumber,
      department,
      yearOfStudy,
      mobileNumber,
      password
    }
  };
}

function validateLoginInput(body) {
  const studentName = String(body.studentName || '').trim();
  const rollNumber = normalizeRollNumber(body.rollNumber);
  const password = String(body.password || '');

  if (!studentName) {
    return { error: 'Please enter your Student Name.' };
  }
  if (!rollNumber) {
    return { error: 'Please enter your College ID / Roll Number.' };
  }
  if (!password) {
    return { error: 'Please enter your Password.' };
  }

  return {
    data: {
      studentName,
      rollNumber,
      password
    }
  };
}

function generateOrderCode() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const suffix = crypto.randomInt(1000, 9999);
  const rand = crypto.randomBytes(1).toString('hex').toUpperCase();
  return `CB-${y}${m}${d}-${suffix}${rand}`;
}

module.exports = {
  SESSION_COOKIE_NAME,
  SESSION_TTL_DAYS,
  hashPassword,
  verifyPassword,
  generateSessionToken,
  hashSessionToken,
  parseCookies,
  normalizeRollNumber,
  sanitizeStudent,
  validateSignupInput,
  validateLoginInput,
  generateOrderCode
};
