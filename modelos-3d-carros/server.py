import http.server
import socketserver
import mimetypes
import os

mimetypes.add_type('model/gltf-binary', '.glb')
mimetypes.add_type('model/gltf+json', '.gltf')
mimetypes.add_type('application/octet-stream', '.glb')

PORT = 8000
DIRECTORY = os.path.dirname(os.path.abspath(__file__))

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)
    def log_message(self, format, *args):
        print("%s - - [%s] %s" % (self.client_address[0], self.log_date_time_string(), format%args))

with socketserver.TCPServer(("0.0.0.0", PORT), Handler) as httpd:
    print(f"Servindo em http://0.0.0.0:{PORT} — pasta: {DIRECTORY}")
    httpd.serve_forever()
