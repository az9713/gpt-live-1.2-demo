"""Run without an API key. All traffic is local, including the fake upstream."""

import asyncio
import unittest
from aiohttp import web
from aiohttp.test_utils import TestServer, TestClient
from unittest.mock import patch
import server


class MeterTests(unittest.TestCase):
    def test_allowance(self):
        with patch.object(server, "DB", ":memory:"):
            db = server.ledger()
        with db:
            first = server.reserve(db, 90)
            self.assertIsNone(server.reserve(db, 90))
            server.settle(db, first, 2.1, "confirmed")
            self.assertEqual(server.budget(db)["reserved"], 3)
            second = server.reserve(db, 90)
            server.settle(db, second, 0, "unconfirmed")
            self.assertEqual(server.budget(db)["reserved"], 123)
            db.execute("UPDATE meter SET held=5878 WHERE id=?", (first,))
        self.assertIsNone(server.reserve(db, 90))
        db.close()


class DeadlineTests(unittest.IsolatedAsyncioTestCase):
    async def test_timeout(self):
        # Patch the endpoint and credentials before opening any session.
        received = []

        async def fake(request):
            ws = web.WebSocketResponse()
            await ws.prepare(request)
            received.append(await ws.receive_json())
            await ws.send_json({"type": "session.started"})
            received.append(await ws.receive_json())
            await ws.send_json({"type": "session.closed", "usage": {"seconds": 1}})
            await ws.close()
            return ws

        remote = web.Application()
        remote.router.add_get("/", fake)
        async with TestServer(remote) as upstream:
            url = str(upstream.make_url("/").with_scheme("ws"))
            with (
                patch.multiple(server, DB=":memory:", UPSTREAM=url, LENGTHS=(1,)),
                patch.object(server, "api_key", return_value="local-fixture"),
            ):
                app = web.Application()
                app["db"] = server.ledger()
                app.router.add_get("/live", server.bridge)
                async with TestClient(TestServer(app)) as c:
                    with self.assertRaises(Exception) as e:
                        await c.ws_connect("/live", origin="https://example.org")
                    self.assertEqual(e.exception.status, 403)
                    async with c.ws_connect(
                        "/live", origin=str(c.make_url("/")).rstrip("/")
                    ) as ws:
                        await ws.send_json({"level": 0, "coach": 0})
                        self.assertEqual((await ws.receive_json())["kind"], "ready")
                        result = await asyncio.wait_for(ws.receive_json(), 4)
                        self.assertEqual(result["reason"], "Time limit")
                        self.assertEqual(result["budget"]["available"], 5999)
                        self.assertEqual(
                            received[0]["session"]["delegation"]["type"], "client"
                        )
                        self.assertFalse(received[0]["session"]["store"])
                        self.assertEqual(received[1]["type"], "session.close")
                app["db"].close()


if __name__ == "__main__":
    unittest.main()
