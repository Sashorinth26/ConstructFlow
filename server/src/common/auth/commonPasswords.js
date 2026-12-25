// Well-known weak passwords (D75). Owner: M1. A short list of our own, not a full one.

// Whole passwords of 12 characters or more that people often choose.
export const COMMON_PASSWORDS = new Set([
  '123456789012', '1234567890123', '12345678901234', '123456123456', '123123123123',
  '112233445566', '121212121212', '987654321098', '1q2w3e4r5t6y', '1qaz2wsx3edc',
  'zaq12wsxcde3', 'qwerty123456', 'qwertyuiop123', 'letmeinplease', 'passwordpassword',
  'iloveyouforever', 'trustno1trustno1',
]);

// Words that stay weak with numbers and signs added, such as "Password123456!".
export const COMMON_WORDS = new Set([
  'abc', 'abcd', 'abcdef', 'admin', 'administrator', 'asdfghjkl', 'changeme', 'colombo',
  'computer', 'construction', 'constructflow', 'dragon', 'football', 'iloveyou', 'letmein',
  'login', 'monkey', 'password', 'princess', 'qwerty', 'qwertyuiop', 'secret', 'sliit',
  'srilanka', 'sunshine', 'superman', 'welcome',
]);
