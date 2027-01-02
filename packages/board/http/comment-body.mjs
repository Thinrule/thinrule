import { hasIncomingSettledDecision } from '../storage/settled-decisions.mjs';
import { readJsonBody } from './body.mjs';

async function readCommentBody(req) {
  const body = await readJsonBody(req);
  if (hasIncomingSettledDecision(body)) {
    throw Object.assign(new Error('SELF_SETTLING_FORBIDDEN: Only an owner action can settle a decision.'), {
      statusCode: 403, code: 'SELF_SETTLING_FORBIDDEN',
    });
  }
  return body;
}

export { readCommentBody };
