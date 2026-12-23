"""Erzeugt ein kompaktes sRGB-ICC-Profil (Version 2.1, Klasse 'mntr') fuer den PDF/A-OutputIntent."""
import struct, sys, io

def s15(v):
    return struct.pack('>i', int(round(v * 65536)))

def xyz(x, y, z):
    return b'XYZ ' + b'\0' * 4 + s15(x) + s15(y) + s15(z)

def desc(text):
    a = text.encode('ascii') + b'\0'
    return (b'desc' + b'\0' * 4 + struct.pack('>I', len(a)) + a
            + struct.pack('>II', 0, 0) + struct.pack('>HB', 0, 0) + b'\0' * 67)

def text(t):
    return b'text' + b'\0' * 4 + t.encode('ascii') + b'\0'

def curv():
    n = 1024
    vals = []
    for i in range(n):
        v = i / (n - 1)
        lin = v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
        vals.append(int(round(lin * 65535)))
    return b'curv' + b'\0' * 4 + struct.pack('>I', n) + struct.pack('>%dH' % n, *vals)

tags = [
    (b'desc', desc('sRGB IEC61966-2.1')),
    (b'cprt', text('No copyright, use freely')),
    (b'wtpt', xyz(0.95045, 1.0, 1.08905)),
    (b'rXYZ', xyz(0.43607, 0.22249, 0.01392)),
    (b'gXYZ', xyz(0.38515, 0.71687, 0.09708)),
    (b'bXYZ', xyz(0.14307, 0.06061, 0.71410)),
    (b'rTRC', curv()),
]
shared = {b'gTRC': b'rTRC', b'bTRC': b'rTRC'}

count = len(tags) + len(shared)
offset = 128 + 4 + 12 * count
table, data, positions = [], b'', {}
for sig, body in tags:
    while (offset + len(data)) % 4:
        data += b'\0'
    pos = offset + len(data)
    positions[sig] = (pos, len(body))
    table.append((sig, pos, len(body)))
    data += body
for sig, src in shared.items():
    pos, ln = positions[src]
    table.append((sig, pos, ln))
while (offset + len(data)) % 4:
    data += b'\0'
size = offset + len(data)

header = struct.pack('>I', size) + b'\0' * 4 + struct.pack('>I', 0x02100000)
header += b'mntr' + b'RGB ' + b'XYZ '
header += struct.pack('>6H', 2026, 1, 1, 0, 0, 0)
header += b'acsp' + b'\0' * 4 + b'\0' * 4 + b'\0' * 4 + b'\0' * 4 + b'\0' * 8
header += struct.pack('>I', 0)  # rendering intent: perceptual
header += s15(0.9642) + s15(1.0) + s15(0.8249)
header += b'\0' * 4 + b'\0' * 16 + b'\0' * 28
assert len(header) == 128, len(header)

tagtable = struct.pack('>I', count) + b''.join(sig + struct.pack('>II', p, l) for sig, p, l in table)
icc = header + tagtable + data
assert len(icc) == size
open(sys.argv[1], 'wb').write(icc)

from PIL import ImageCms, Image
prof = ImageCms.ImageCmsProfile(io.BytesIO(icc))
print('ok', size, 'bytes', repr(ImageCms.getProfileDescription(prof)))
t = ImageCms.buildTransform(ImageCms.createProfile('sRGB'), prof, 'RGB', 'RGB')
print('transform test', ImageCms.applyTransform(Image.new('RGB', (1, 1), (200, 100, 50)), t).getpixel((0, 0)))
