// The shape of every successful answer (05_API_CONTRACT.md, section 2). Owner: M3.
export const answer = (req, res, data, status = 200) =>
  res.status(status).json({ data, meta: { requestId: req.id } });
