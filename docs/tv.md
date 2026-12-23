# App da TV (LG webOS)

O id do app é `com.cabraljv.cabralflix`, então ele convive com o Moonfin na mesma TV. O pacote leva dois bundles, um
moderno e um ES5 para TVs antigas, e escolhe ao abrir. Este fork só empacota para webOS: Tizen, Fire TV e Xbox
saíram.

## Gerar o pacote

```bash
npm ci
npm i -g @webos-tools/cli    # uma vez: traz ares-package, ares-install...
npm run package:webos
```

O resultado é `out/Cabralflix_webOS_v<versão>.ipk`. A versão vem do `package.json`. Ela continua sendo a do Moonfin de
onde o fork partiu, então duas builds diferentes podem ter o mesmo número: para saber o que está instalado, guarde o
commit de onde a build saiu.

## Instalar

1. Na TV, instale o app **Developer Mode** da LG, entre com uma conta de desenvolvedor, ligue o *Dev Mode* e o
   *Key Server*.
2. No computador, cadastre a TV e pegue a chave dela:

   ```bash
   ares-setup-device                  # nome (ex.: tv), IP da TV, porta 9922, usuário prisoner
   ares-novacom --device tv --getkey  # pede a senha que aparece no Developer Mode
   ```

3. Instale e abra:

   ```bash
   ares-install --device tv out/Cabralflix_webOS_v*.ipk
   ares-launch --device tv com.cabraljv.cabralflix
   ```

Instalar por cima mantém o login e as configurações. A sessão do Developer Mode expira; renove no app da TV antes disso,
ou os apps instalados assim somem.

**Computador em outra rede que a TV:** se um servidor na rede da TV aceita SSH, abra um túnel e cadastre a TV como
`127.0.0.1`:

```bash
ssh -N -L 9922:<ip-da-tv>:9922 -L 9998:<ip-da-tv>:9998 usuario@servidor
```

## Depurar

`ares-inspect --device tv --app com.cabraljv.cabralflix` abre o DevTools do Chrome na TV. `tools/cdp.mjs` usa a mesma
porta para apertar teclas, avaliar código e tirar print pelo terminal:

```bash
CDP=http://<ip-da-tv>:9998 node tools/cdp.mjs keys 450 Down Down Right
CDP=http://<ip-da-tv>:9998 node tools/cdp.mjs shot tela.png
```

`npm run dev` abre o app no navegador do computador. Serve para iterar rápido, mas foco, desempenho e vídeo só se
confirmam na TV.
