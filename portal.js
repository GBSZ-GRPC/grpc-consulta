'use strict'
const $ = (id) => document.getElementById(id)

// Conecta prioritariamente ao serviço v3 (/portal) com fallback automático para (/acervo) durante transição
const API_V3 = 'https://eljetjxnjurimgjamgzb.supabase.co/functions/v1/portal'
const API_V2 = 'https://eljetjxnjurimgjamgzb.supabase.co/functions/v1/acervo'
let activeApi = API_V3

let token = ''
let busy = false
let currentFilename = 'dossie-regras-ccee.md'

function msg(text, isError = false) {
  const el = $('status')
  el.textContent = text
  el.classList.toggle('err', Boolean(isError))
}

function tela(id) {
  for (const name of ['consulta', 'previa']) $(name).hidden = id !== name
  $('sair').hidden = !token
  $('cred').disabled = $('cred').hidden = Boolean(token)
  $('aprovar').checked = false
  validar()
  msg('')
}

function limpar() {
  token = ''
  $('texto').value = ''
  $('senha').value = ''
  $('pergunta').value = ''
  $('usuario').value = ''
  tela('consulta')
}

async function post(op, body = {}) {
  const send = (baseUrl) =>
    fetch(`${baseUrl}/${op}`, {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify(body),
    })

  let r = await send(activeApi)
  if (r.status === 404 && activeApi === API_V3 && op === 'entrar') {
    activeApi = API_V2
    r = await send(activeApi)
  }
  if (r.status === 401) limpar()
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.error || 'Falha ao consultar o servidor central.')
  return data
}

async function run(fn) {
  if (busy) return
  busy = true
  for (const id of ['soSkill', 'buscar', 'sair', 'voltar', 'copiarAbrir', 'baixarMd']) {
    $(id).disabled = true
  }
  msg('Consultando fontes oficiais…')
  try {
    await fn()
  } catch (e) {
    msg(
      e.message === 'Failed to fetch'
        ? 'Falha de conexão com o servidor central. Verifique sua rede.'
        : e.message,
      true
    )
  } finally {
    busy = false
    for (const id of ['soSkill', 'buscar', 'sair', 'voltar']) {
      $(id).disabled = false
    }
    validar()
  }
}

function rota() {
  const instalar = location.hash === '#instalar'
  const chave = location.hash.match(/^#demanda=(REGRA-\d{1,10})$/i)?.[1]
  for (const id of ['intro', 'pesquisa', 'ajuda']) $(id).hidden = instalar
  for (const id of ['introInstalar', 'opcoes', 'instrucoes', 'soSkill']) $(id).hidden = !instalar
  $('pergunta').required = !instalar
  $('buscar').innerHTML = instalar
    ? 'Baixar plugin 3.0 (.zip) <span>↓</span>'
    : 'Preparar dossiê auditado <span>→</span>'
  if (chave) {
    $('pergunta').value = `Analise a ${chave.toUpperCase()} considerando todos os campos e comentários e proponha uma solução com testes.`
  }
}

window.addEventListener('hashchange', rota)
rota()

async function baixarPacote(tipo) {
  const { nome, arquivo } = await post('pacote', { tipo })
  const bytes = Uint8Array.from(atob(arquivo), (c) => c.charCodeAt(0))
  const blob = new Blob([bytes], { type: 'application/zip' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  msg(
    tipo === 'plugin'
      ? 'Pacote baixado! No ChatGPT, abra Plugins → + → Adicionar arquivo ZIP (sem descompactar).'
      : 'Pacote avulso da skill baixado para ferramentas compatíveis com SKILL.md.'
  )
}

const exemplos = [
  'Explique a sigla MOT_F, suas equações, dimensões e notas no PDF oficial.',
  'Analise a REGRA-692 e proponha uma solução com testes numéricos e análise pós-vigência.',
  'Quais cálculos e cadernos seriam afetados se alterássemos a metodologia da MOT_F?',
  'Quais foram as diferenças registradas do Caderno 10 entre as versões 2024.1.0 e 2026.1.0?',
]

document.querySelectorAll('.chips button').forEach((b, i) => {
  b.onclick = () => {
    $('pergunta').value = exemplos[i]
    $('pergunta').focus()
  }
})

$('consulta').onsubmit = (e) => {
  e.preventDefault()
  const tipo = location.hash === '#instalar' ? (e.submitter === $('soSkill') ? 'skill' : 'plugin') : null
  run(async () => {
    if (!token) {
      const pass = $('senha').value
      $('senha').value = ''
      token = (await post('entrar', { login: $('usuario').value.trim().toLowerCase(), password: pass })).token
      tela('consulta')
    }
    if (tipo) return baixarPacote(tipo)
    msg('Consultando Appfire (Jira, campos e comentários) e o acervo das Regras CCEE…')
    const r = await post('preparar', { pergunta: $('pergunta').value.trim() })
    currentFilename = r.titulo_arquivo || 'dossie-regras-ccee.md'
    $('texto').value = r.texto
    tela('previa')
  })
}

function validar() {
  const ready = !busy && $('aprovar').checked && Boolean($('texto').value.trim())
  $('copiarAbrir').disabled = !ready
  $('baixarMd').disabled = !ready
}

$('texto').oninput = () => {
  $('aprovar').checked = false
  validar()
}
$('aprovar').onchange = validar
$('voltar').onclick = () => tela('consulta')

$('copiarAbrir').onclick = async () => {
  if (!$('aprovar').checked) return
  try {
    await navigator.clipboard.writeText($('texto').value)
    msg('Dossiê copiado para a área de transferência! Cole (Ctrl+V) na conversa do ChatGPT aberta.')
    window.open('https://chatgpt.com/', '_blank', 'noopener,noreferrer')
  } catch {
    $('texto').select()
    msg('Selecione e copie o texto (Ctrl+C) e cole em https://chatgpt.com/.', true)
  }
}

$('baixarMd').onclick = () => {
  if (!$('aprovar').checked) return
  const blob = new Blob([$('texto').value], { type: 'text/markdown; charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = currentFilename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  msg(`Arquivo ${currentFilename} baixado. Anexe-o no ChatGPT (Plus ou Gratuito) e envie sua pergunta.`)
}

$('sair').onclick = () =>
  run(async () => {
    try {
      await post('sair')
    } finally {
      limpar()
    }
  })

tela('consulta')
