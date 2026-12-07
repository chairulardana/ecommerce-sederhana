import Swal from 'sweetalert2'

export interface BuyerOrderDetails {
  customerName: string
  customerLocation: string
}

const STORAGE_KEY = 'buyer_order_info_v1'

export function loadSavedBuyerInfo(): Partial<BuyerOrderDetails> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Partial<BuyerOrderDetails>
    return {
      customerName: parsed.customerName ?? '',
      customerLocation: parsed.customerLocation ?? '',
    }
  } catch {
    return {}
  }
}

export function saveBuyerInfo(info: BuyerOrderDetails) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(info))
  } catch {
    // Abaikan jika storage penuh atau diblokir
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export async function promptBuyerNameAndLocation(
  initial?: Partial<BuyerOrderDetails>
): Promise<BuyerOrderDetails | null> {
  const saved = loadSavedBuyerInfo()
  const defaultName = escapeHtml(
    (initial?.customerName ?? saved.customerName ?? '').trim()
  )
  const defaultLocation = escapeHtml(
    (initial?.customerLocation ?? saved.customerLocation ?? '').trim()
  )

  const result = await Swal.fire({
    title: 'Data Pemesan & Lokasi',
    html: `
      <div style="text-align:left;display:flex;flex-direction:column;gap:12px;margin-top:8px;">
        <div>
          <label for="swal-buyer-name" style="display:block;font-size:12px;color:#cbd5e1;margin-bottom:4px;">
            Nama Lengkap *
          </label>
          <input
            id="swal-buyer-name"
            class="swal2-input"
            style="margin:0;width:100%;box-sizing:border-box;font-size:14px;background:#020617;color:#f8fafc;border:1px solid #334155;"
            placeholder="Contoh: Rizky Pratama"
            value="${defaultName}"
          />
        </div>
        <div>
          <label for="swal-buyer-location" style="display:block;font-size:12px;color:#cbd5e1;margin-bottom:4px;">
            Lokasi / Kecamatan / Kota (buat cek ongkir) *
          </label>
          <input
            id="swal-buyer-location"
            class="swal2-input"
            style="margin:0;width:100%;box-sizing:border-box;font-size:14px;background:#020617;color:#f8fafc;border:1px solid #334155;"
            placeholder="Contoh: Medan Timur, Medan / Jl. ..."
            value="${defaultLocation}"
          />
        </div>
      </div>
    `,
    background: '#0f172a',
    color: '#f8fafc',
    showCancelButton: true,
    confirmButtonText: 'Lanjut Pesan',
    cancelButtonText: 'Batal',
    confirmButtonColor: '#00BAA8',
    cancelButtonColor: '#334155',
    focusConfirm: false,
    didOpen: () => {
      const nameInput = document.getElementById(
        'swal-buyer-name'
      ) as HTMLInputElement | null
      nameInput?.focus()
    },
    preConfirm: () => {
      const nameEl = document.getElementById(
        'swal-buyer-name'
      ) as HTMLInputElement | null
      const locEl = document.getElementById(
        'swal-buyer-location'
      ) as HTMLInputElement | null

      const customerName = (nameEl?.value ?? '').trim()
      const customerLocation = (locEl?.value ?? '').trim()

      if (!customerName) {
        Swal.showValidationMessage('Nama wajib diisi dulu.')
        return false
      }
      if (!customerLocation) {
        Swal.showValidationMessage(
          'Lokasi / alamat / kecamatan wajib diisi biar ongkir bisa dicek.'
        )
        return false
      }

      return { customerName, customerLocation }
    },
  })

  if (!result.isConfirmed || !result.value) {
    return null
  }

  saveBuyerInfo(result.value)
  return result.value
}