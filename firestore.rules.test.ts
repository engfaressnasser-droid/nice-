import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');

test('security rules enforce default deny, trackingToken, unpaid payment initial state, and RBAC', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');

  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rules, /function isAdmin\(\)/);
  assert.match(rules, /function isStaff\(\)/);
  assert.match(rules, /email_verified == true/);
  assert.match(rules, /incoming\(\)\.status == 'pending'/);
  assert.match(rules, /incoming\(\)\.paymentStatus == 'unpaid'/);
  assert.match(rules, /incoming\(\)\.trackingToken == orderId/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(\['status', 'updatedAt', 'acceptedBy', 'cancelReason'\]\)/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(\['paymentStatus', 'paidBy', 'paidAt', 'updatedAt'\]\)/);
  assert.match(rules, /orderId\.size\(\) >= 32/);
  assert.match(rules, /data\.active == true/);
});
