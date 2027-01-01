function extractReplyBeforeAfterShotUrls(comment, reply) {
  const cid = encodeURIComponent(String(comment?.id || ''));
  const rid = encodeURIComponent(String(reply?.id || ''));
  const replyItems = [];
  if (reply?.shotFile && cid && rid) {
    replyItems.push({
      label: String(reply.shotLabel || '').trim().toLowerCase(),
      url: `api/comments/${cid}/replies/${rid}/shot`,
    });
  }
  for (const att of Array.isArray(reply?.attachments) ? reply.attachments : []) {
    const url =
      att?.url ||
      (att?.id && cid && rid ? `api/comments/${cid}/replies/${rid}/attachments/${encodeURIComponent(att.id)}` : '');
    if (url) {
      replyItems.push({
        label: String(att?.label || '').trim().toLowerCase(),
        url,
      });
    }
  }
  const beforeReply = replyItems.find((x) => x.label === 'before');
  const afterReply = replyItems.find((x) => x.label === 'after');
  let beforeShotUrl = beforeReply?.url || '';
  if (!beforeShotUrl && cid) {
    const cAtts = Array.isArray(comment?.attachments) ? comment.attachments : [];
    const cBeforeAtt = cAtts.find((a) => String(a?.label || '').trim().toLowerCase() === 'before');
    if (cBeforeAtt?.url) {
      beforeShotUrl = cBeforeAtt.url;
    } else if (cBeforeAtt?.id) {
      beforeShotUrl = `api/comments/${cid}/attachments/${encodeURIComponent(cBeforeAtt.id)}`;
    } else if (comment?.shotFile && String(comment?.shotLabel || '').trim().toLowerCase() !== 'after') {
      beforeShotUrl = `api/comments/${cid}/shot`;
    }
  }
  const afterShotUrl = afterReply?.url || '';
  return { beforeShotUrl, afterShotUrl };
}

export { extractReplyBeforeAfterShotUrls };
