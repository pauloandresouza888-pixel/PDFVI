"""Servidor do preview: serve a raiz do repositório.

Serve tanto o visualizador/jogo (modelos-3d-carros/) quanto os entregáveis do
Roblox (roblox-carros/), para que os .obj e o script Luau possam ser baixados.

Bloqueia .git e qualquer dotfile — não há motivo para expô-los no preview.
"""
import http.server
import socketserver
import mimetypes
import os

mimetypes.add_type('model/gltf-binary', '.glb')
mimetypes.add_type('model/gltf+json', '.gltf')
mimetypes.add_type('model/vnd.obj', '.obj')
mimetypes.add_type('text/plain; charset=utf-8', '.obj')
mimetypes.add_type('text/plain; charset=utf-8', '.lua')

PORT = 8000
DIRECTORY = os.path.dirname(os.path.abspath(__file__))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def _bloqueado(self, path):
        partes = path.replace('\\', '/').split('/')
        return any(p.startswith('.') for p in partes if p)

    def do_GET(self):
        if self._bloqueado(self.path):
            self.send_error(403, "Bloqueado")
            return
        return super().do_GET()

    def do_HEAD(self):
        if self._bloqueado(self.path):
            self.send_error(403, "Bloqueado")
            return
        return super().do_HEAD()

    def log_message(self, fmt, *args):
        print("%s - - [%s] %s" % (self.client_address[0], self.log_date_time_string(), fmt % args))


socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("0.0.0.0", PORT), Handler) as httpd:
    print(f"Servindo em http://0.0.0.0:{PORT} — raiz: {DIRECTORY}")
    httpd.serve_forever()
