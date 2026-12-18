# Colocar o Unids no ar (Render)

O jogo precisa de um servidor Node com WebSocket. O Render (plano gratuito) serve e já entrega HTTPS, necessário para o microfone e o chat de voz.

1. Crie uma conta no GitHub e um repositório novo chamado `unids` (pode ser privado).
2. Nesta pasta, envie o projeto:
   ```
   git init
   git add .
   git commit -m "Unids"
   git branch -M main
   git remote add origin https://github.com/SEU-USUARIO/unids.git
   git push -u origin main
   ```
3. Crie uma conta em https://render.com, clique em **New → Blueprint**, escolha o repositório `unids` e confirme. O arquivo `render.yaml` já tem tudo configurado.
4. Quando terminar (uns 2 minutos), o Render mostra o link, algo como `https://unids-xxxx.onrender.com`. Esse é o endereço do jogo.

Observações:
- No plano gratuito o servidor "dorme" depois de uns 15 minutos sem uso e a primeira visita demora cerca de 1 minuto para acordar.
- As salas ficam na memória: se o servidor reiniciar ou dormir, as partidas em andamento se perdem.
- O chat de voz usa conexão direta entre os jogadores. Em algumas redes (4G de certas operadoras, Wi-Fi corporativo) ele pode falhar; um servidor TURN resolveria isso.
