// The shape of every successful answer (05_API_CONTRACT.md, section 2). Owner: M3.
export function answer(req, res, data, status = 200) {
  // A mistake in the code: the route asks for a key, and nothing used it.
  if (req.repeat && !req.repeat.used) throw new Error('This route has a key but did not use repeats.run.');
  res.status(status).json({ data, meta: { requestId: req.id } });
}

// A list: the records, and in "meta" the counts for the pages (section 1).
export function answerList(req, res, { items, ...counts }) {
  res.json({ data: items, meta: { requestId: req.id, ...counts } });
}
